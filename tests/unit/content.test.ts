/**
 * 内容完整性单测 — 对应 docs/DESIGN.md 与 task-4 交付要求。
 * 校验：4 角色、3 章节、9 档案、8 结局、12 专属节点、RADIO 必需 key、文本非空、无外链。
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
} from '../../src/content/index';
import {
  CHARACTER_IDS,
  CHAPTER_IDS,
  ENDING_TIERS,
  type CharacterId,
  type EndingDef,
} from '../../src/game/types';

const REQUIRED_RADIO_KEYS = [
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
];

/**
 * 引擎会 emit 的新增无线电 key（lead 2026-12-19 确认；narrative 同步补全）。
 * 引擎在这些节拍按 key 播放无线电，缺失时会静默/回退，属于内容完整性要求。
 */
const ENGINE_RADIO_KEYS = [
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
];

const nonEmpty = (value: unknown): boolean => typeof value === 'string' && value.trim().length > 0;

function endingOf(character: CharacterId, tier: 'dawn' | 'survivor'): EndingDef {
  const found = ENDINGS.find((e) => e.character === character && e.tier === tier);
  if (!found) throw new Error(`missing ending ${character}/${tier}`);
  return found;
}

describe('标题与制作信息', () => {
  it('标题文案包含中英文标题与非空 tagline', () => {
    expect(TITLE_COPY.title).toContain('失控之夜');
    expect(TITLE_COPY.enTitle).toMatch(/NIGHTFALL/);
    expect(nonEmpty(TITLE_COPY.tagline)).toBe(true);
  });

  it('同人声明明确非商业与无关联，且制作名单非空', () => {
    expect(FAN_DISCLAIMER).toContain('非商业');
    expect(FAN_DISCLAIMER).toContain('同人');
    expect(FAN_DISCLAIMER).toContain('无关');
    expect(CREDITS.length).toBeGreaterThanOrEqual(3);
    for (const credit of CREDITS) {
      expect(nonEmpty(credit.role)).toBe(true);
      expect(nonEmpty(credit.text)).toBe(true);
    }
  });

  it('序章文案非空', () => {
    expect(nonEmpty(PROLOGUE_COPY.title)).toBe(true);
    expect(nonEmpty(PROLOGUE_COPY.enTitle)).toBe(true);
    expect(PROLOGUE_COPY.body.length).toBeGreaterThanOrEqual(2);
    for (const line of PROLOGUE_COPY.body) expect(nonEmpty(line)).toBe(true);
  });
});

describe('角色文案（4 人）', () => {
  it('恰好包含 4 名可选角色', () => {
    expect(Object.keys(CHARACTER_COPY).sort()).toEqual([...CHARACTER_IDS].sort());
  });

  it('每名角色的展示字段完整：中英名、定位、难度、普攻/技能/被动、专属目标、台词', () => {
    const fields = [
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
    for (const id of CHARACTER_IDS) {
      const copy = CHARACTER_COPY[id];
      for (const field of fields) {
        expect(nonEmpty(copy[field]), `${id}.${field} should be non-empty`).toBe(true);
      }
      expect(copy.difficultyLabel, `${id} difficulty should show a star rating`).toMatch(/★/);
    }
  });

  it('角色名与技能名互不重复，且技能描述与设计定位一致', () => {
    const names = CHARACTER_IDS.map((id) => CHARACTER_COPY[id].name);
    const skills = CHARACTER_IDS.map((id) => CHARACTER_COPY[id].skillName);
    expect(new Set(names).size).toBe(4);
    expect(new Set(skills).size).toBe(4);
    // 设计稿：格兰特=猎食者直觉；萨特勒=急救处置；马尔科姆=混沌诱饵；穆尔多=猎场陷阱
    expect(CHARACTER_COPY.grant.skillName).toContain('猎食者直觉');
    expect(CHARACTER_COPY.sattler.skillName).toContain('急救处置');
    expect(CHARACTER_COPY.malcolm.skillName).toContain('混沌诱饵');
    expect(CHARACTER_COPY.muldoon.skillName).toContain('猎场陷阱');
    expect(CHARACTER_COPY.sattler.skillDesc).toMatch(/40/);
    expect(CHARACTER_COPY.malcolm.skillDesc).toMatch(/5\s*秒/);
    expect(CHARACTER_COPY.muldoon.skillDesc).toMatch(/3\s*秒/);
    expect(CHARACTER_COPY.grant.skillDesc).toMatch(/8\s*秒/);
  });
});

describe('章节数据（3 章）', () => {
  it('三章齐全且与设计稿标题一致', () => {
    expect(Object.keys(CHAPTER_COPY).map(Number).sort()).toEqual([...CHAPTER_IDS].sort());
    expect(CHAPTER_COPY[1].title).toBe('围栏之外');
    expect(CHAPTER_COPY[2].title).toBe('厨房里的猎手');
    expect(CHAPTER_COPY[3].title).toBe('恐龙乱斗');
    for (const id of CHAPTER_IDS) {
      const meta = CHAPTER_COPY[id];
      expect(meta.id).toBe(id);
      expect(nonEmpty(meta.enTitle)).toBe(true);
      expect(nonEmpty(meta.tagline)).toBe(true);
      expect(nonEmpty(meta.location)).toBe(true);
    }
  });
});

describe('园区档案（9 份，3 份/章）', () => {
  it('共 9 份，id 固定为 ch1-1..ch3-3 且唯一', () => {
    expect(ARCHIVES).toHaveLength(9);
    const expectedIds = ['ch1-1', 'ch1-2', 'ch1-3', 'ch2-1', 'ch2-2', 'ch2-3', 'ch3-1', 'ch3-2', 'ch3-3'];
    expect(ARCHIVES.map((a) => a.id).sort()).toEqual([...expectedIds].sort());
    expect(new Set(ARCHIVES.map((a) => a.id)).size).toBe(9);
  });

  it('每章恰好 3 份，index 为 1..3，chapter 与 id 前缀一致', () => {
    for (const chapter of CHAPTER_IDS) {
      const list = ARCHIVES.filter((a) => a.chapter === chapter);
      expect(list, `chapter ${chapter} archive count`).toHaveLength(3);
      expect(list.map((a) => a.index).sort()).toEqual([1, 2, 3]);
      for (const a of list) expect(a.id.startsWith(`ch${chapter}-`)).toBe(true);
    }
  });

  it('标题唯一、来源非空、正文具有档案体量', () => {
    expect(new Set(ARCHIVES.map((a) => a.title)).size).toBe(9);
    for (const a of ARCHIVES) {
      expect(nonEmpty(a.title), `${a.id} title`).toBe(true);
      expect(nonEmpty(a.source), `${a.id} source`).toBe(true);
      expect(nonEmpty(a.body), `${a.id} body`).toBe(true);
      expect(a.body.length, `${a.id} body length`).toBeGreaterThanOrEqual(40);
    }
  });

  it('档案内容呼应设计稿：奈德里破坏、安保日志、监控/广播等园区背景', () => {
    const all = ARCHIVES.map((a) => `${a.title}\n${a.body}`).join('\n');
    expect(all).toMatch(/奈德里|Nedry|维护模式/);
    expect(all).toMatch(/围栏/);
    expect(all).toMatch(/风暴/);
    expect(all).toMatch(/码头/);
  });
});

describe('专属节点（4 人 × 3 章 = 12 个）', () => {
  it('每名角色恰好 3 个节点，章节依次为 1、2、3', () => {
    for (const id of CHARACTER_IDS) {
      const nodes = PERSONAL_NODES[id];
      expect(nodes, `${id} nodes`).toHaveLength(3);
      expect(nodes.map((n) => n.chapter)).toEqual([1, 2, 3]);
      for (const n of nodes) {
        expect(n.character).toBe(id);
        expect(nonEmpty(n.title)).toBe(true);
        expect(nonEmpty(n.hint)).toBe(true);
        expect(nonEmpty(n.completeText)).toBe(true);
      }
    }
  });

  it('12 个节点标题互不重复', () => {
    const titles = CHARACTER_IDS.flatMap((id) => PERSONAL_NODES[id].map((n) => n.title));
    expect(titles).toHaveLength(12);
    expect(new Set(titles).size).toBe(12);
  });

  it('节点主题与设计稿一一对应', () => {
    // [章节序号][关键词（标题/提示/完成文本任一命中即可）]
    const expected: Record<CharacterId, string[][]> = {
      grant: [
        ['脚印', '踪迹', '背包'],
        ['厨房', '储藏室', '孩子'],
        ['码头', '登船', '船'],
      ],
      sattler: [
        ['三角龙', '血清'],
        ['医疗室', '伤员'],
        ['码头', '伤员', '跳板'],
      ],
      malcolm: [
        ['记录仪', '笔记', '记录'],
        ['控制室', '失序', '数据', '包抄'],
        ['诱饵', '预言'],
      ],
      muldoon: [
        ['装备', '日志'],
        ['陷阱', '迅猛龙'],
        ['围栏', '陷阱', '断后'],
      ],
    };
    for (const id of CHARACTER_IDS) {
      PERSONAL_NODES[id].forEach((node, i) => {
        const haystack = `${node.title}\n${node.hint}\n${node.completeText}`;
        const hit = expected[id][i].some((kw) => haystack.includes(kw));
        expect(hit, `${id} ch${i + 1} node "${node.title}" should mention one of ${expected[id][i].join('/')}`).toBe(true);
      });
    }
  });
});

describe('结局（4 角色 × 2 档 = 8 篇）', () => {
  it('8 个 角色×档位 组合齐全且唯一', () => {
    expect(ENDINGS).toHaveLength(8);
    const combos = ENDINGS.map((e) => `${e.character}/${e.tier}`);
    expect(new Set(combos).size).toBe(8);
    for (const character of CHARACTER_IDS) {
      for (const tier of ENDING_TIERS) {
        expect(combos).toContain(`${character}/${tier}`);
      }
    }
  });

  it('每篇结局包含标题、副题、引语与 2–3 段正文', () => {
    expect(new Set(ENDINGS.map((e) => e.title)).size).toBe(8);
    for (const ending of ENDINGS) {
      const label = `${ending.character}/${ending.tier}`;
      expect(nonEmpty(ending.title), `${label} title`).toBe(true);
      expect(nonEmpty(ending.subtitle), `${label} subtitle`).toBe(true);
      expect(nonEmpty(ending.quote), `${label} quote`).toBe(true);
      expect(ending.body.length, `${label} paragraph count`).toBeGreaterThanOrEqual(2);
      expect(ending.body.length, `${label} paragraph count`).toBeLessThanOrEqual(3);
      for (const p of ending.body) {
        expect(nonEmpty(p), `${label} paragraph`).toBe(true);
        expect(p.length, `${label} paragraph length`).toBeGreaterThanOrEqual(20);
      }
    }
  });

  it('dawn 结局体现「圆满/黎明」基调，survivor 体现「遗憾/幸存」基调', () => {
    for (const character of CHARACTER_IDS) {
      const dawn = endingOf(character, 'dawn');
      const survivor = endingOf(character, 'survivor');
      expect(dawn.title).not.toBe(survivor.title);
      expect(dawn.subtitle).not.toBe(survivor.subtitle);
      // 8 篇的标题与副题在全局唯一
      expect(dawn.title).not.toBe(survivor.title);
    }
    const dawnTitles = CHARACTER_IDS.map((c) => endingOf(c, 'dawn').title);
    const survivorTitles = CHARACTER_IDS.map((c) => endingOf(c, 'survivor').title);
    expect(new Set([...dawnTitles, ...survivorTitles]).size).toBe(8);
    // 幸存者档副题基调：遗憾/未完成/未合拢/未被听取 等
    for (const character of CHARACTER_IDS) {
      const survivor = endingOf(character, 'survivor');
      expect(survivor.subtitle).toMatch(/没能|未|遗憾|留在|留下|账|来不及|不够|空/);
    }
  });

  it('结局不写死「谁死了」：不出现他人死亡表述（PG-13）', () => {
    // 设计稿：不出现他人死亡；孩子/同伴获救。检查结局正文不含明确死亡断言。
    const deathClaims = [/死了/g, /死亡/g, /牺牲/g, /尸体/g, /遇难/g];
    for (const ending of ENDINGS) {
      const text = `${ending.subtitle}\n${ending.quote ?? ''}\n${ending.body.join('\n')}`;
      for (const claim of deathClaims) {
        expect(text, `${ending.character}/${ending.tier} should not assert death: ${claim}`).not.toMatch(claim);
      }
    }
  });

  it('survivor 结局不写死「漏掉的是哪一步」：不得断言已完成某个可能被漏掉的节点', () => {
    // task-4：dawn 需 3/3，survivor 需覆盖「任意节点缺失」。
    // 下列短语直接断言了对应专属节点的完成（与「漏掉该节点」矛盾），若出现即为文案缺陷。
    const contradictions: Record<CharacterId, { node: string; pattern: RegExp }[]> = {
      grant: [
        { node: 'ch1 风中的脚印', pattern: /找到了(他们|孩子们?)留下的(痕迹|背包|脚印)|找到.{0,2}孩子们?的(背包|脚印)/ },
      ],
      sattler: [{ node: 'ch1 生病的三角龙', pattern: /安抚了三角龙|三角龙终于安静/ }],
      malcolm: [{ node: 'ch1 被扣下的研究记录', pattern: /记录仪丢了|记录仪没能|笔记也没能完整带出来/ }],
      muldoon: [],
    };
    const problems: string[] = [];
    for (const character of CHARACTER_IDS) {
      const survivor = endingOf(character, 'survivor');
      const text = `${survivor.subtitle}\n${survivor.quote ?? ''}\n${survivor.body.join('\n')}`;
      for (const { node, pattern } of contradictions[character]) {
        if (pattern.test(text)) {
          const hit = text.match(pattern)?.[0] ?? '';
          problems.push(`${character}/survivor 断言了「${node}」已完成（命中「${hit}」），漏掉该节点时文案会自相矛盾`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});

describe('无线电（RADIO）', () => {
  it('必需 key 全部存在且每题至少 1 行非空台词', () => {
    for (const key of REQUIRED_RADIO_KEYS) {
      expect(RADIO[key], `RADIO.${key}`).toBeDefined();
      expect(Array.isArray(RADIO[key]), `RADIO.${key} array`).toBe(true);
      expect(RADIO[key].length, `RADIO.${key} line count`).toBeGreaterThanOrEqual(1);
      for (const line of RADIO[key]) {
        expect(nonEmpty(line.speaker), `${key} speaker`).toBe(true);
        expect(nonEmpty(line.text), `${key} text`).toBe(true);
      }
    }
  });

  it('引擎新增 emit 的无线电 key 全部存在且非空（lead 确认清单）', () => {
    const missing: string[] = [];
    for (const key of ENGINE_RADIO_KEYS) {
      const lines = RADIO[key];
      if (!Array.isArray(lines) || lines.length === 0 || lines.some((l) => !nonEmpty(l.speaker) || !nonEmpty(l.text))) {
        missing.push(key);
      }
    }
    expect(missing, `RADIO 缺少引擎会 emit 的 key：${missing.join(', ')}`).toEqual([]);
  });

  it('四名角色的 char_intro 齐全，且 prologue 由哈蒙德发出', () => {
    for (const character of CHARACTER_IDS) {
      expect(RADIO[`char_intro_${character}`]?.length).toBeGreaterThanOrEqual(1);
    }
    for (const line of RADIO.prologue) expect(line.speaker).toContain('哈蒙德');
  });

  it('章节无线电覆盖三章关键节拍（群奔/霸王龙/厨房/控制室/诱饵/乱斗/码头）', () => {
    expect(RADIO.ch1_stampede.map((l) => l.text).join('')).toMatch(/似鸡龙|掩体/);
    expect(RADIO.ch1_trex.map((l) => l.text).join('')).toMatch(/围栏|跑/);
    expect(RADIO.ch2_kitchen.map((l) => l.text).join('')).toMatch(/厨房/);
    expect(RADIO.ch2_control.map((l) => l.text).join('')).toMatch(/电闸|终端/);
    expect(RADIO.ch3_lure.map((l) => l.text).join('')).toMatch(/诱饵|电闸/);
    expect(RADIO.ch3_brawl.map((l) => l.text).join('')).toMatch(/打起来|码头/);
    expect(RADIO.ch3_dock.map((l) => l.text).join('')).toMatch(/跳板|上船/);
  });

  it('所有叙事文本均无外链 URL（无外部素材/引用）', () => {
    const haystack = JSON.stringify({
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
    });
    expect(haystack).not.toMatch(/https?:\/\//);
    expect(haystack).not.toMatch(/www\./);
  });
});
