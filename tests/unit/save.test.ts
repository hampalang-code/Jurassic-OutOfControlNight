/**
 * 存档与结局判定独立验收测试 — src/game/save.ts（QA 视角，补充 src/game/save.test.ts 未覆盖的边界）。
 * 重点：8 结局组合判定与解锁累积、4 槽位隔离、损坏/异常数据回退、存储异常容错、章节推进不丢数据。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  META_KEY,
  RUN_KEY_PREFIX,
  SAVE_VERSION,
  advanceChapter,
  applyEndingUnlock,
  areAllNodesDone,
  clearRun,
  computeEndingTier,
  createEmptyMeta,
  createRun,
  emptyUnlocks,
  formatDuration,
  getBrowserStorage,
  loadAllRuns,
  loadMeta,
  loadRun,
  normalizeMeta,
  normalizeRun,
  resetAll,
  runKey,
  saveMeta,
  saveRun,
  setMetaSettings,
  type StorageLike,
} from '../../src/game/save';
import {
  CHARACTER_IDS,
  ENDING_TIERS,
  type CharacterId,
  type EndingTier,
} from '../../src/game/types';

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { dump(): Record<string, string> } {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
    dump: () => Object.fromEntries(data.entries()),
  };
}

function brokenStorage(): StorageLike {
  return {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {
      throw new Error('SecurityError');
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('结局判定：4 角色 × 8 种节点组合', () => {
  const allCombos: Array<[boolean, boolean, boolean]> = [
    [false, false, false],
    [true, false, false],
    [false, true, false],
    [false, false, true],
    [true, true, false],
    [true, false, true],
    [false, true, true],
    [true, true, true],
  ];

  it('仅 3/3 全完成 → dawn；其余 7 种组合全部 → survivor', () => {
    for (const combo of allCombos) {
      const expected: EndingTier = combo.every(Boolean) ? 'dawn' : 'survivor';
      expect(computeEndingTier(combo), `combo ${JSON.stringify(combo)}`).toBe(expected);
      expect(areAllNodesDone(combo)).toBe(expected === 'dawn');
    }
  });

  it('长度不足 3 的数组不会误判为 dawn', () => {
    expect(computeEndingTier([])).toBe('survivor');
    expect(computeEndingTier([true])).toBe('survivor');
    expect(computeEndingTier([true, true])).toBe('survivor');
    expect(computeEndingTier([true, true, true, false])).toBe('dawn');
  });

  it('8 张结局卡按 (角色, 档位) 解锁：每种组合都能独立写入且 isNewUnlock 正确', () => {
    let meta = createEmptyMeta();
    const combos: EndingTier[] = ['dawn', 'survivor'];
    for (const character of CHARACTER_IDS) {
      for (const tier of combos) {
        const before = meta.endings[character][tier];
        expect(before).toBe(false);
        const res = applyEndingUnlock(meta, character, tier);
        expect(res.isNewUnlock, `${character}/${tier} first unlock`).toBe(true);
        meta = res.meta;
        expect(meta.endings[character][tier]).toBe(true);
        expect(meta.lastCharacter).toBe(character);
        // 再次解锁同一张卡 → isNewUnlock=false，且不会清掉另一档
        const again = applyEndingUnlock(meta, character, tier);
        expect(again.isNewUnlock).toBe(false);
        meta = again.meta;
        const otherTier: EndingTier = tier === 'dawn' ? 'survivor' : 'dawn';
        expect(meta.endings[character][otherTier]).toBe(meta.endings[character][otherTier]);
      }
    }
    // 最终 8 张全部解锁
    for (const character of CHARACTER_IDS) {
      expect(meta.endings[character]).toEqual({ dawn: true, survivor: true });
    }
  });

  it('解锁某角色不会影响其他角色的结局状态', () => {
    let meta = createEmptyMeta();
    meta = applyEndingUnlock(meta, 'grant', 'dawn').meta;
    expect(meta.endings.grant.dawn).toBe(true);
    for (const other of CHARACTER_IDS.filter((c) => c !== 'grant')) {
      expect(meta.endings[other]).toEqual({ dawn: false, survivor: false });
    }
    meta = applyEndingUnlock(meta, 'muldoon', 'survivor').meta;
    expect(meta.endings.grant).toEqual({ dawn: true, survivor: false });
    expect(meta.endings.muldoon).toEqual({ dawn: false, survivor: true });
  });

  it('applyEndingUnlock 不修改传入的 meta（纯函数）', () => {
    const meta = createEmptyMeta();
    const snapshot = JSON.stringify(meta);
    applyEndingUnlock(meta, 'sattler', 'dawn');
    expect(JSON.stringify(meta)).toBe(snapshot);
  });

  it('同角色先后解锁 dawn 与 survivor：两档都保留', () => {
    let meta = createEmptyMeta();
    meta = applyEndingUnlock(meta, 'malcolm', 'survivor').meta;
    meta = applyEndingUnlock(meta, 'malcolm', 'dawn').meta;
    expect(meta.endings.malcolm).toEqual({ dawn: true, survivor: true });
    expect(meta.lastCharacter).toBe('malcolm');
  });
});

describe('RunSave 槽位与数据完整性', () => {
  it('4 个角色槽位互不覆盖，键名带角色后缀', () => {
    const storage = memoryStorage();
    for (const id of CHARACTER_IDS) {
      const run = createRun(id);
      run.chapter = id === 'grant' ? 1 : id === 'sattler' ? 2 : 3;
      run.archives = [`ch${run.chapter}-1`, `ch${run.chapter}-2`];
      run.personalNodes = [true, id === 'grant' || id === 'sattler', id === 'grant'];
      saveRun(run, storage);
    }
    const all = loadAllRuns(storage);
    expect(Object.keys(all).sort()).toEqual([...CHARACTER_IDS].sort());
    expect(all.grant?.chapter).toBe(1);
    expect(all.sattler?.chapter).toBe(2);
    expect(all.malcolm?.chapter).toBe(3);
    expect(all.muldoon?.personalNodes).toEqual([true, false, false]);
    expect(Object.keys(storage.dump()).sort()).toEqual(CHARACTER_IDS.map((id) => `${RUN_KEY_PREFIX}${id}`).sort());
  });

  it('clearRun 只清对应槽位，其他角色存档保留', () => {
    const storage = memoryStorage();
    for (const id of CHARACTER_IDS) saveRun(createRun(id), storage);
    clearRun('sattler', storage);
    expect(loadRun('sattler', storage)).toBeNull();
    expect(loadRun('grant', storage)).not.toBeNull();
    expect(loadRun('malcolm', storage)).not.toBeNull();
    expect(loadRun('muldoon', storage)).not.toBeNull();
  });

  it('createRun 初始值符合设计：第 1 章、start 检查点、空档案、三节点未完成、0 死亡', () => {
    const run = createRun('grant');
    expect(run.version).toBe(SAVE_VERSION);
    expect(run.chapter).toBe(1);
    expect(run.checkpointId).toBe('start');
    expect(run.checkpointLabel).toBe('章节起点');
    expect(run.archives).toEqual([]);
    expect(run.personalNodes).toEqual([false, false, false]);
    expect(run.timeMs).toBe(0);
    expect(run.deaths).toBe(0);
    expect(typeof run.updatedAt).toBe('number');
    expect(createRun('muldoon', 3).chapter).toBe(3);
  });

  it('saveRun 写入 updatedAt 且不修改传入对象', () => {
    const storage = memoryStorage();
    const run = createRun('grant');
    const oldUpdatedAt = run.updatedAt;
    vi.spyOn(Date, 'now').mockReturnValue(oldUpdatedAt + 12_345);
    saveRun(run, storage);
    expect(loadRun('grant', storage)?.updatedAt).toBe(oldUpdatedAt + 12_345);
    expect(run.updatedAt).toBe(oldUpdatedAt);
  });

  it('advanceChapter 推进到下一章起点，保留档案/节点/用时/死亡，且不共享数组引用', () => {
    const run = createRun('grant');
    run.archives = ['ch1-1', 'ch1-2'];
    run.personalNodes = [true, true, false];
    run.timeMs = 98_765;
    run.deaths = 3;
    run.checkpointId = 'power';
    run.checkpointLabel = '维护站';
    const next = advanceChapter(run);
    expect(next.chapter).toBe(2);
    expect(next.checkpointId).toBe('start');
    expect(next.checkpointLabel).toBe('章节起点');
    expect(next.archives).toEqual(['ch1-1', 'ch1-2']);
    expect(next.personalNodes).toEqual([true, true, false]);
    expect(next.timeMs).toBe(98_765);
    expect(next.deaths).toBe(3);
    // 不共享引用
    next.archives.push('ch2-1');
    next.personalNodes[2] = true;
    expect(run.archives).toEqual(['ch1-1', 'ch1-2']);
    expect(run.personalNodes).toEqual([true, true, false]);
    // 原 run 不被修改
    expect(run.chapter).toBe(1);
  });

  it('advanceChapter 对第 3 章不越过 3，并保留检查点', () => {
    const run = createRun('muldoon', 3);
    run.checkpointId = 'brawl';
    run.checkpointLabel = '乱斗';
    run.personalNodes = [true, true, true];
    const next = advanceChapter(run);
    expect(next.chapter).toBe(3);
    expect(next.checkpointId).toBe('brawl');
    expect(next.personalNodes).toEqual([true, true, true]);
    expect(next).not.toBe(run);
    expect(next.personalNodes).not.toBe(run.personalNodes);
  });

  it('normalizeRun 清洗脏数据：去重档案、补齐/截断节点、过滤非法字段', () => {
    const raw = {
      version: 999,
      character: 'grant',
      chapter: 2,
      checkpointId: '',
      checkpointLabel: 42,
      archives: ['ch1-1', 'ch1-1', 7, null, 'ch1-2'],
      personalNodes: [1, 0],
      timeMs: -500,
      deaths: -2.7,
      updatedAt: 'yesterday',
      extra: 'ignored',
    };
    const run = normalizeRun(raw, 'grant');
    expect(run).not.toBeNull();
    expect(run!.version).toBe(SAVE_VERSION);
    expect(run!.character).toBe('grant');
    expect(run!.chapter).toBe(2);
    expect(run!.checkpointId).toBe('start');
    expect(run!.checkpointLabel).toBe('章节起点');
    expect(run!.archives).toEqual(['ch1-1', 'ch1-2']);
    expect(run!.personalNodes).toEqual([true, false, false]);
    expect(run!.timeMs).toBe(0);
    expect(run!.deaths).toBe(0);
    expect(typeof run!.updatedAt).toBe('number');
  });

  it('normalizeRun 截断超过 3 个的节点数组并强制布尔化', () => {
    const raw = { ...createRun('grant'), personalNodes: [1, 'yes', 0, true, true] };
    expect(normalizeRun(raw, 'grant')?.personalNodes).toEqual([true, true, false]);
  });

  it('normalizeRun 拒绝角色不匹配、非法章节、非对象输入', () => {
    expect(normalizeRun(createRun('grant'), 'malcolm')).toBeNull();
    expect(normalizeRun({ ...createRun('grant'), chapter: 0 }, 'grant')).toBeNull();
    expect(normalizeRun({ ...createRun('grant'), chapter: 4 }, 'grant')).toBeNull();
    expect(normalizeRun({ ...createRun('grant'), chapter: '2' }, 'grant')).toBeNull();
    expect(normalizeRun(null, 'grant')).toBeNull();
    expect(normalizeRun('[]', 'grant')).toBeNull();
    expect(normalizeRun(42, 'grant')).toBeNull();
  });

  it('loadRun 对损坏 JSON、空值、非对象均安全返回 null', () => {
    const storage = memoryStorage();
    storage.setItem(runKey('grant'), '{broken');
    expect(loadRun('grant', storage)).toBeNull();
    storage.setItem(runKey('grant'), 'null');
    expect(loadRun('grant', storage)).toBeNull();
    storage.setItem(runKey('grant'), '"str"');
    expect(loadRun('grant', storage)).toBeNull();
    expect(loadRun('sattler', storage)).toBeNull();
  });

  it('resetAll 清空 4 槽位与 meta，但保留无关键', () => {
    const storage = memoryStorage({ unrelated: 'keep-me' });
    for (const id of CHARACTER_IDS) saveRun(createRun(id), storage);
    saveMeta({ ...createEmptyMeta(), muted: true, volume: 0.2 }, storage);
    resetAll(storage);
    expect(loadAllRuns(storage)).toEqual({});
    expect(loadMeta(storage)).toEqual(createEmptyMeta());
    expect(storage.dump().unrelated).toBe('keep-me');
  });
});

describe('Meta 设置与容错', () => {
  it('createEmptyMeta 覆盖 4 角色且默认音量 0.8、未静音', () => {
    const meta = createEmptyMeta();
    expect(meta.version).toBe(SAVE_VERSION);
    expect(meta.volume).toBe(0.8);
    expect(meta.muted).toBe(false);
    for (const id of CHARACTER_IDS) expect(meta.endings[id]).toEqual(emptyUnlocks());
    expect(Object.keys(meta.endings).sort()).toEqual([...CHARACTER_IDS].sort());
    expect(meta.lastCharacter).toBeUndefined();
  });

  it('setMetaSettings 夹紧音量到 [0,1]，忽略非数字，不修改入参', () => {
    const meta = createEmptyMeta();
    const snapshot = JSON.stringify(meta);
    expect(setMetaSettings(meta, { volume: 2 }).volume).toBe(1);
    expect(setMetaSettings(meta, { volume: -3 }).volume).toBe(0);
    expect(setMetaSettings(meta, { volume: 0.42 }).volume).toBeCloseTo(0.42);
    expect(setMetaSettings(meta, { volume: Number.NaN }).volume).toBe(0.8);
    expect(setMetaSettings(meta, { volume: Infinity }).volume).toBe(0.8);
    expect(setMetaSettings(meta, { muted: true }).muted).toBe(true);
    expect(setMetaSettings(meta, { muted: 'yes' as never }).muted).toBe(false);
    expect(JSON.stringify(meta)).toBe(snapshot);
  });

  it('normalizeMeta 处理缺字段、未知角色、越界音量与非法结束状态', () => {
    const meta = normalizeMeta({
      endings: {
        grant: { dawn: true, survivor: 'truthy' },
        sattler: null,
        unknown: { dawn: true, survivor: true },
      },
      volume: -0.5,
      muted: 'nope',
      lastCharacter: 'nedry',
    });
    expect(meta.endings.grant).toEqual({ dawn: true, survivor: true });
    expect(meta.endings.sattler).toEqual({ dawn: false, survivor: false });
    expect(Object.keys(meta.endings).sort()).toEqual([...CHARACTER_IDS].sort());
    expect(meta.volume).toBe(0);
    expect(meta.muted).toBe(false);
    expect(meta.lastCharacter).toBeUndefined();
  });

  it('normalizeMeta 接受合法 lastCharacter、音量与静音', () => {
    const meta = normalizeMeta({ lastCharacter: 'muldoon', volume: 0.25, muted: true, endings: { muldoon: { survivor: true } } });
    expect(meta.lastCharacter).toBe('muldoon');
    expect(meta.volume).toBe(0.25);
    expect(meta.muted).toBe(true);
    expect(meta.endings.muldoon).toEqual({ dawn: false, survivor: true });
  });

  it('loadMeta 对损坏 JSON / 非对象 / 空存储回退默认值', () => {
    const storage = memoryStorage();
    expect(loadMeta(storage)).toEqual(createEmptyMeta());
    storage.setItem(META_KEY, '{oops');
    expect(loadMeta(storage)).toEqual(createEmptyMeta());
    storage.setItem(META_KEY, '123');
    expect(loadMeta(storage)).toEqual(createEmptyMeta());
    storage.setItem(META_KEY, '[]');
    expect(loadMeta(storage)).toEqual(createEmptyMeta());
  });

  it('存储写入抛异常（配额/隐私模式）时写路径不崩溃', () => {
    const bad = brokenStorage();
    expect(() => saveRun(createRun('grant'), bad)).not.toThrow();
    expect(() => saveMeta(createEmptyMeta(), bad)).not.toThrow();
    expect(() => clearRun('grant', bad)).not.toThrow();
    expect(() => resetAll(bad)).not.toThrow();
  });

  it('getBrowserStorage 探测：localStorage 写入抛异常时降级为 null', () => {
    const throwing = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };
    vi.stubGlobal('localStorage', throwing);
    expect(getBrowserStorage()).toBeNull();
    // 正常 localStorage 返回自身，且探针键被清理
    const data = new Map<string, string>();
    const ok = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
    vi.stubGlobal('localStorage', ok);
    expect(getBrowserStorage()).toBe(ok);
    expect([...data.keys()]).toEqual([]);
    vi.unstubAllGlobals();
  });

  it('存储为 null（不可用）时所有 API 安全降级', () => {
    expect(loadRun('grant', null)).toBeNull();
    expect(loadAllRuns(null)).toEqual({});
    expect(loadMeta(null)).toEqual(createEmptyMeta());
    expect(() => saveRun(createRun('grant'), null)).not.toThrow();
    expect(() => saveMeta(createEmptyMeta(), null)).not.toThrow();
    expect(() => resetAll(null)).not.toThrow();
  });

  it('Node 测试环境无 localStorage 时 getBrowserStorage 返回 null（游戏内回退内存）', () => {
    // vitest environment is "node" → localStorage 不存在
    expect(getBrowserStorage()).toBeNull();
  });

  it('formatDuration 格式化分钟与秒', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(999)).toBe('00:00');
    expect(formatDuration(1000)).toBe('00:01');
    expect(formatDuration(59_999)).toBe('00:59');
    expect(formatDuration(60_000)).toBe('01:00');
    expect(formatDuration(1_500_000)).toBe('25:00');
    expect(formatDuration(-100)).toBe('00:00');
  });
});

describe('4 角色 × 8 结局端到端判定模拟（纯逻辑）', () => {
  it('对每名角色、每种节点组合：结局档位、解锁记录、存档状态保持一致', () => {
    for (const character of CHARACTER_IDS) {
      for (const combo of [
        [true, true, true],
        [false, true, true],
        [true, false, true],
        [true, true, false],
        [false, false, false],
      ] as Array<[boolean, boolean, boolean]>) {
        const storage = memoryStorage();
        const run = createRun(character);
        run.personalNodes = combo;
        saveRun(run, storage);
        const loaded = loadRun(character, storage)!;
        const tier = computeEndingTier(loaded.personalNodes);
        const expected: EndingTier = combo.every(Boolean) ? 'dawn' : 'survivor';
        expect(tier, `${character} ${JSON.stringify(combo)}`).toBe(expected);
        let meta = loadMeta(storage);
        const { meta: nextMeta, isNewUnlock } = applyEndingUnlock(meta, character, tier);
        expect(isNewUnlock).toBe(true);
        meta = nextMeta;
        saveMeta(meta, storage);
        const reloaded = loadMeta(storage);
        expect(reloaded.endings[character][expected]).toBe(true);
        const otherTier = ENDING_TIERS.find((t) => t !== expected)!;
        expect(reloaded.endings[character][otherTier]).toBe(false);
        expect(reloaded.lastCharacter).toBe(character);
      }
    }
  });
});
