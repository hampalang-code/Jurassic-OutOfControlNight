/**
 * 角色配置与敌人调参完整性测试 — src/game/characters.ts。
 * 校验设计稿：4 套「普攻 + 主动技能 + 被动」、玩家 100 血、6 种恐龙中可战斗/可击退配置、
 * 霸王龙不可击败、迅猛龙/双脊龙可被击退、似鸡龙为环境事件。
 */
import { describe, expect, it } from 'vitest';
import {
  ARCHIVE_TOTAL,
  CHARACTER_KITS,
  DODGE_COOLDOWN,
  DODGE_DURATION,
  DODGE_IFRAMES,
  ENEMY_TUNING,
  PERSONAL_NODE_COUNT,
  PLAYER_MAX_HP,
  getCharacterKit,
} from '../../src/game/characters';
import { CHARACTER_IDS, type CharacterId } from '../../src/game/types';

describe('角色配置（4 套）', () => {
  it('恰好 4 名角色，id 与 CHARACTER_IDS 一致，getCharacterKit 可取到', () => {
    expect(Object.keys(CHARACTER_KITS).sort()).toEqual([...CHARACTER_IDS].sort());
    for (const id of CHARACTER_IDS) {
      expect(getCharacterKit(id).id).toBe(id);
    }
  });

  it('所有角色 100 血、具备闪避参数与主动技能冷却', () => {
    for (const id of CHARACTER_IDS) {
      const kit = CHARACTER_KITS[id];
      expect(kit.maxHp, `${id} maxHp`).toBe(100);
      expect(kit.maxHp).toBe(PLAYER_MAX_HP);
      expect(kit.speed).toBeGreaterThan(0);
      expect(kit.dodge.speed).toBeGreaterThan(0);
      expect(kit.dodge.duration).toBeGreaterThan(0);
      expect(kit.dodge.iframes).toBeGreaterThanOrEqual(kit.dodge.duration);
      expect(kit.dodge.cooldown).toBeGreaterThan(0);
      expect(kit.skill.cooldown).toBeGreaterThan(0);
      expect([1, 2, 3]).toContain(kit.difficulty);
    }
    expect([DODGE_COOLDOWN, DODGE_DURATION, DODGE_IFRAMES].every((n) => n > 0)).toBe(true);
  });

  it('普攻类型符合设计：格兰特/萨特勒近战；马尔科姆/穆尔多远程', () => {
    expect(CHARACTER_KITS.grant.attack.kind).toBe('melee');
    expect(CHARACTER_KITS.sattler.attack.kind).toBe('melee');
    expect(CHARACTER_KITS.malcolm.attack.kind).toBe('ranged');
    expect(CHARACTER_KITS.muldoon.attack.kind).toBe('ranged');
    for (const id of CHARACTER_IDS) {
      const a = CHARACTER_KITS[id].attack;
      expect(a.damage).toBeGreaterThan(0);
      expect(a.range).toBeGreaterThan(0);
      expect(a.cooldown).toBeGreaterThan(0);
      expect(a.noise).toBeGreaterThanOrEqual(0);
      if (a.kind === 'ranged') expect(a.projectileSpeed).toBeGreaterThan(0);
    }
  });

  it('角色强度符合定位：穆尔多射程最远，格兰特单发近战伤害最高，马尔科姆信号枪伤害最低', () => {
    const melee = CHARACTER_IDS.filter((id) => CHARACTER_KITS[id].attack.kind === 'melee');
    const ranged = CHARACTER_IDS.filter((id) => CHARACTER_KITS[id].attack.kind === 'ranged');
    // 近战伤害：格兰特 > 萨特勒
    expect(CHARACTER_KITS.grant.attack.damage).toBeGreaterThan(CHARACTER_KITS.sattler.attack.damage);
    // 远程射程：穆尔多 > 马尔科姆；远程伤害：穆尔多 > 马尔科姆
    expect(CHARACTER_KITS.muldoon.attack.range).toBeGreaterThan(CHARACTER_KITS.malcolm.attack.range);
    expect(CHARACTER_KITS.muldoon.attack.damage).toBeGreaterThan(CHARACTER_KITS.malcolm.attack.damage);
    expect(CHARACTER_KITS.malcolm.attack.damage).toBeLessThanOrEqual(CHARACTER_KITS.grant.attack.damage);
    // 近战射程短于远程
    expect(Math.max(...melee.map((id) => CHARACTER_KITS[id].attack.range))).toBeLessThan(
      Math.min(...ranged.map((id) => CHARACTER_KITS[id].attack.range)),
    );
    // 技能冷却在合理范围（设计：8s 直觉为持续时间，其余 9–15s 冷却）
    for (const id of CHARACTER_IDS) {
      expect(CHARACTER_KITS[id].skill.cooldown, `${id} skill cooldown`).toBeGreaterThanOrEqual(8);
      expect(CHARACTER_KITS[id].skill.cooldown, `${id} skill cooldown`).toBeLessThanOrEqual(20);
    }
  });

  it('难度星级与设计一致：萨特勒 1★、格兰特/穆尔多 2★、马尔科姆 3★', () => {
    const expected: Record<CharacterId, 1 | 2 | 3> = { grant: 2, sattler: 1, malcolm: 3, muldoon: 2 };
    for (const id of CHARACTER_IDS) expect(CHARACTER_KITS[id].difficulty, id).toBe(expected[id]);
  });
});

describe('敌人调参（6 种恐龙中的可战斗/事件个体）', () => {
  it('包含霸王龙、迅猛龙、双脊龙、似鸡龙（腕龙/三角龙为非敌对奇观/支线）', () => {
    expect(Object.keys(ENEMY_TUNING).sort()).toEqual(['dilophosaurus', 'gallimimus', 'raptor', 'trex']);
  });

  it('霸王龙不可击败：血量远超可击退目标，且攻击伤害最高', () => {
    expect(ENEMY_TUNING.trex.maxHp).toBeGreaterThanOrEqual(9999);
    expect(ENEMY_TUNING.trex.attackDamage).toBe(35);
    expect(ENEMY_TUNING.trex.attackDamage).toBeGreaterThan(ENEMY_TUNING.raptor.attackDamage);
    expect(ENEMY_TUNING.trex.attackDamage).toBeGreaterThan(ENEMY_TUNING.dilophosaurus.attackDamage);
    expect(ENEMY_TUNING.trex.sightRange).toBeGreaterThan(ENEMY_TUNING.raptor.sightRange);
  });

  it('迅猛龙可击退/麻醉/陷阱：有有限血量、攻击前摇与恢复窗口', () => {
    const r = ENEMY_TUNING.raptor;
    expect(r.maxHp).toBeGreaterThan(0);
    expect(r.maxHp).toBeLessThan(ENEMY_TUNING.trex.maxHp);
    expect(r.attackDamage).toBeGreaterThanOrEqual(15);
    expect(r.windup).toBeGreaterThan(0);
    expect(r.recover).toBeGreaterThan(0);
    expect(r.cooldown).toBeGreaterThan(0);
    expect(r.attackRange).toBeGreaterThan(0);
  });

  it('双脊龙为远程毒液喷吐：攻击距离显著大于近战，前摇较长', () => {
    const d = ENEMY_TUNING.dilophosaurus;
    expect(d.maxHp).toBeLessThan(ENEMY_TUNING.raptor.maxHp);
    expect(d.attackRange).toBeGreaterThan(ENEMY_TUNING.raptor.attackRange * 2);
    expect(d.windup).toBeGreaterThan(ENEMY_TUNING.raptor.windup);
    expect(d.attackDamage).toBeGreaterThan(0);
  });

  it('似鸡龙为环境事件：高速冲撞危险，不主动索敌', () => {
    const g = ENEMY_TUNING.gallimimus;
    expect(g.speed).toBeGreaterThan(ENEMY_TUNING.raptor.chaseSpeed);
    expect(g.sightRange).toBe(0);
    expect(g.attackDamage).toBeGreaterThan(0);
  });

  it('恐龙单次伤害在 10–35 区间，玩家 100 血下最多可承受 2–3 次重击（非秒杀）', () => {
    for (const key of Object.keys(ENEMY_TUNING) as Array<keyof typeof ENEMY_TUNING>) {
      const dmg = ENEMY_TUNING[key].attackDamage;
      expect(dmg, `${key} damage`).toBeGreaterThanOrEqual(10);
      expect(dmg, `${key} damage`).toBeLessThanOrEqual(35);
      expect(dmg, `${key} should not one-shot`).toBeLessThan(PLAYER_MAX_HP);
    }
  });
});

describe('全局常量', () => {
  it('档案总数 9、专属节点数 3', () => {
    expect(ARCHIVE_TOTAL).toBe(9);
    expect(PERSONAL_NODE_COUNT).toBe(3);
  });
});
