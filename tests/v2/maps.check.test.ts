import { describe, expect, it } from 'vitest';
import { MAPS } from '../../src/v2/world/maps';
import { PROP_KEY_SET } from '../../src/v2/world/props';
import { validateMap } from '../../src/v2/world/validate';
import { requiredMapInteractables, QUEST_TARGETS, requiredMapInteractables as req } from '../../src/v2/content/ids';
import { CHAPTER_IDS, type ChapterId } from '../../src/v2/game/types';

function bfsReach(map: (typeof MAPS)['ch1']): Set<number> {
  const CELL = 40;
  const cols = Math.ceil(map.width / CELL);
  const rows = Math.ceil(map.height / CELL);
  const key = (cx: number, cy: number) => cy * cols + cx;
  const blocked = (cx: number, cy: number): boolean => {
    const x = cx * CELL + CELL / 2;
    const y = cy * CELL + CELL / 2;
    for (const o of map.obstacles) {
      const ob = o as typeof o & { _destroyed?: boolean };
      if (ob._destroyed) continue;
      // ignore destructible obstacles for reachability (player can break? player cannot; but leave for BFS check strict except low)
      if (o.kind === 'destructible') continue;
      if (x >= o.x - 6 && x <= o.x + o.w + 6 && y >= o.y - 6 && y <= o.y + o.h + 6) return true;
    }
    return false;
  };
  const start = key(Math.floor(map.entry.x / CELL), Math.floor(map.entry.y / CELL));
  if (blocked(Math.floor(map.entry.x / CELL), Math.floor(map.entry.y / CELL))) return new Set();
  const seen = new Set<number>([start]);
  const q: Array<[number, number]> = [[Math.floor(map.entry.x / CELL), Math.floor(map.entry.y / CELL)]];
  while (q.length) {
    const [cx, cy] = q.shift()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const k = key(nx, ny);
      if (seen.has(k) || blocked(nx, ny)) continue;
      seen.add(k);
      q.push([nx, ny]);
    }
  }
  return seen;
}
function reachablePoint(reach: Set<number>, x: number, y: number, map: (typeof MAPS)['ch1']): boolean {
  const CELL = 40;
  const cols = Math.ceil(map.width / CELL);
  const cx = Math.floor(x / CELL);
  const cy = Math.floor(y / CELL);
  for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) {
    if (reach.has((cy + dy) * cols + (cx + dx))) return true;
  }
  return false;
}

describe('v2 map integrity (all chapters)', () => {
  for (const ch of CHAPTER_IDS) {
    it(`ch${ch}: required interactables, props, safehouses, NPCs, caches, reachability`, () => {
      const map = MAPS[`ch${ch}` as 'ch1' | 'ch2' | 'ch3'];
      expect(map).toBeTruthy();
      expect(map.chapter).toBe(ch);
      expect(map.props.length).toBeGreaterThanOrEqual(200);
      expect(map.obstacles.length).toBeGreaterThanOrEqual(80);
      const res = validateMap(map);
      const hardErrors = res.issues.filter((i) => i.level === 'error');
      expect(hardErrors, JSON.stringify(hardErrors.slice(0, 8))).toEqual([]);
      for (const p of map.props) expect(PROP_KEY_SET.has(p.key), `bad prop ${p.key}`).toBe(true);
      const required = requiredMapInteractables(ch);
      const ids = map.interactables.map((i) => i.id);
      for (const id of required) {
        const count = ids.filter((x) => x === id).length;
        expect(count, `required ${id} count`).toBe(1);
      }
      // quest targets
      for (const [qid, targets] of Object.entries(QUEST_TARGETS)) {
        if (!qid.startsWith(`sq-ch${ch}-`)) continue;
        for (const t of targets) if (t.startsWith('sq:')) expect(ids).toContain(t);
      }
      // safehouses
      const shIds = map.safehouses.map((s) => s.id);
      expect(shIds.length).toBeGreaterThanOrEqual(2);
      // NPCs per chapter
      const npcIds = map.npcs.map((n) => n.id);
      if (ch === 1) { expect(npcIds).toContain('zhou'); expect(npcIds).toContain('xiaoman'); }
      if (ch === 2) expect(npcIds).toContain('linlan');
      if (ch === 3) expect(npcIds).toContain('ahai');
      // T-Rex spawn
      expect(map.spawns.some((s) => s.species === 'trex' && s.behavior === 'boss')).toBe(true);
      // weapon/ammo/material coverage
      const weapons = new Set(map.caches.filter((c) => c.kind === 'weapon').map((c) => c.weapon));
      for (const w of ['pistol', 'shotgun', 'rifle', 'tranq', 'flare', 'stun']) expect(weapons.has(w as never), `weapon cache ${w}`).toBe(true);
      const ammos = new Set(map.caches.filter((c) => c.kind === 'ammo').map((c) => c.ammo));
      for (const a of ['ammo_pistol', 'ammo_shotgun', 'ammo_rifle', 'ammo_tranq', 'ammo_flare']) expect(ammos.has(a as never), `ammo cache ${a}`).toBe(true);
      const mats = new Set(map.caches.filter((c) => c.kind === 'material').map((c) => c.material));
      for (const m of ['electronics', 'metal', 'cloth', 'chemicals', 'wood']) expect(mats.has(m as never), `material cache ${m}`).toBe(true);
      // anchors
      expect(map.anchors).toBeTruthy();
      expect(map.anchors?.['start'], 'anchor start').toBeTruthy();
      expect(['arena', 'brawl', 'storm', 'lure', 'paddock', 'courtyard'].some((a) => map.anchors?.[a]), 'event anchor').toBe(true);
      // reachability from entry to required interactables, safehouses, npcs
      const reach = bfsReach(map);
      expect(reach.size).toBeGreaterThan(50);
      for (const id of required) {
        const it = map.interactables.find((i) => i.id === id)!;
        // interact radius may allow standing nearby; check a 4-cell neighborhood
        const ok = reachablePoint(reach, it.x, it.y, map);
        expect(ok, `unreachable interactable ${id} at ${it.x},${it.y}`).toBe(true);
      }
      for (const sh of map.safehouses) {
        expect(reachablePoint(reach, sh.doorX ?? sh.x, sh.doorY ?? sh.y, map), `unreachable safehouse ${sh.id}`).toBe(true);
      }
      for (const n of map.npcs) expect(reachablePoint(reach, n.x, n.y, map), `unreachable npc ${n.id}`).toBe(true);
      // at least one explosive barrel prop and electric fence obstacle
      expect(map.props.some((p) => p.key === 'explosive_barrel')).toBe(true);
      expect(map.obstacles.some((o) => o.kind === 'fence' && (o.tag ?? '').includes('electric'))).toBe(true);
    });
  }
});
