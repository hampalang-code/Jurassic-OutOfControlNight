/**
 * World-map contract tests for v2.0.
 *
 * Covers: validateMap, required interactables (exactly once, narrative order), safehouses/NPCs/nests,
 * prop vocabulary & counts, obstacle/POI containment, grid-BFS walkability from entry to every
 * required interactable / safehouse / NPC / cache / nest / POI, cache economy (all 6 weapons, 5 ammo
 * types, 5 materials, consumables), T-Rex boss routes, electric fences, event/art/engine anchors,
 * and deterministic generation (no Math.random / Date at import time).
 *
 * BFS model mirrors the engine's movement budget: 100u cells (48–50 columns across — the design's
 * 40–50 cell grid), obstacle inflation 22u (player collision radius), reachability tolerance 95u
 * (interact radius 70–100, safehouse door radius 90).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAPS } from './maps';
import { PROP_KEY_SET, PROP_KEYS } from './props';
import { validateMap } from './validate';
import type { V2MapDef, V2Obstacle } from './types';
import {
  ARCHIVE_IDS,
  LOG_IDS,
  MAIN_INTERACTABLES,
  NODE_IDS,
  NPC_CHAPTER,
  QUEST_TARGETS,
  SAFEHOUSE_IDS,
  SIDE_QUEST_IDS,
  nodeId,
  requiredMapInteractables,
} from '../content/ids';
import { AMMO, MATERIALS, WEAPONS } from '../game/data';
import {
  AMMO_IDS,
  CHARACTER_IDS,
  CONSUMABLE_IDS,
  DINO_SPECIES,
  MATERIAL_IDS,
  NPC_IDS,
  REGION_IDS,
  WEAPON_IDS,
} from '../game/types';
import type { NpcId, RegionId } from '../game/types';

/* ------------------------------- test helpers ------------------------------- */

const CELL = 100;
const PAD = 22;
const TOL = 95;
const CHAPTER_OF: Record<RegionId, 1 | 2 | 3> = { ch1: 1, ch2: 2, ch3: 3 };
const EXPECTED_SIZE: Record<RegionId, { width: number; height: number }> = {
  ch1: { width: 5000, height: 2800 },
  ch2: { width: 4800, height: 2700 },
  ch3: { width: 5000, height: 2800 },
};

interface Circle {
  x: number;
  y: number;
  r: number;
}

function circleRectOverlap(cx: number, cy: number, r: number, o: V2Obstacle): boolean {
  const nx = Math.max(o.x, Math.min(cx, o.x + o.w));
  const ny = Math.max(o.y, Math.min(cy, o.y + o.h));
  return (nx - cx) ** 2 + (ny - cy) ** 2 < r * r;
}

function pointInRect(x: number, y: number, o: { x: number; y: number; w: number; h: number }, pad = 0): boolean {
  return x >= o.x - pad && x <= o.x + o.w + pad && y >= o.y - pad && y <= o.y + o.h + pad;
}

interface Grid {
  cols: number;
  rows: number;
  dist: Int32Array;
  entryBlocked: boolean;
  blocked: Uint8Array;
}

function buildGrid(map: V2MapDef): Grid {
  const cols = Math.ceil(map.width / CELL);
  const rows = Math.ceil(map.height / CELL);
  const blocked = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = c * CELL + CELL / 2;
      const cy = r * CELL + CELL / 2;
      let hit = cx < 26 || cy < 26 || cx > map.width - 26 || cy > map.height - 26;
      if (!hit) {
        for (const o of map.obstacles) {
          if (pointInRect(cx, cy, o, PAD)) {
            hit = true;
            break;
          }
        }
      }
      blocked[r * cols + c] = hit ? 1 : 0;
    }
  }
  const sc = Math.floor(map.entry.x / CELL);
  const sr = Math.floor(map.entry.y / CELL);
  const dist = new Int32Array(cols * rows).fill(-1);
  if (blocked[sr * cols + sc]) return { cols, rows, dist, entryBlocked: true, blocked };
  const queue = [sr * cols + sc];
  dist[sr * cols + sc] = 0;
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++]!;
    const cr = Math.floor(cur / cols);
    const cc = cur % cols;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nr = cr + dr;
      const nc = cc + dc;
      if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
      const ni = nr * cols + nc;
      if (blocked[ni] || dist[ni] >= 0) continue;
      dist[ni] = dist[cur]! + 1;
      queue.push(ni);
    }
  }
  return { cols, rows, dist, entryBlocked: false, blocked };
}

/** Minimum distance from (x,y) to any reachable grid cell centre. */
function nearestReachable(grid: Grid, x: number, y: number): { dist: number; cx: number; cy: number } {
  let best = Infinity;
  let bx = 0;
  let by = 0;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      if (grid.dist[r * grid.cols + c]! < 0) continue;
      const cx = c * CELL + CELL / 2;
      const cy = r * CELL + CELL / 2;
      const d = Math.hypot(cx - x, cy - y);
      if (d < best) {
        best = d;
        bx = cx;
        by = cy;
      }
    }
  }
  return { dist: best, cx: bx, cy: by };
}

const GRIDS = new Map<RegionId, Grid>();
function gridFor(region: RegionId): Grid {
  let g = GRIDS.get(region);
  if (!g) {
    g = buildGrid(MAPS[region]);
    GRIDS.set(region, g);
  }
  return g;
}

function obstacleAt(map: V2MapDef, x: number, y: number, r: number): V2Obstacle | undefined {
  return map.obstacles.find((o) => circleRectOverlap(x, y, r, o));
}

function clearObstacle(map: V2MapDef, label: string, x: number, y: number, r: number): void {
  const hit = obstacleAt(map, x, y, r);
  expect(hit, `${label} (${x},${y}) r=${r} overlaps obstacle ${hit?.tag ?? '?'} (${hit?.x},${hit?.y},${hit?.w},${hit?.h})`).toBeUndefined();
}

function reachableWithin(region: RegionId, label: string, x: number, y: number, tol = TOL): void {
  const g = gridFor(region);
  expect(g.entryBlocked, `${region}: entry cell is blocked`).toBe(false);
  const near = nearestReachable(g, x, y);
  expect(
    near.dist,
    `${region}: ${label} (${x},${y}) unreachable; nearest reachable cell ${near.dist.toFixed(0)}u away at (${near.cx},${near.cy})`,
  ).toBeLessThanOrEqual(tol);
}

/* ------------------------------ expected content ------------------------------ */

const EXPECTED_SAFEHOUSES: Record<RegionId, Array<{ id: string; namePart: string }>> = {
  ch1: [
    { id: 'ch1-ranger', namePart: '护林站' },
    { id: 'ch1-shed', namePart: '维护站' },
  ],
  ch2: [
    { id: 'ch2-lobby', namePart: '大厅' },
    { id: 'ch2-security', namePart: '保安室' },
  ],
  ch3: [
    { id: 'ch3-lure', namePart: '诱饵站' },
    { id: 'ch3-dock', namePart: '调度室' },
  ],
};

const EXPECTED_NPCS: Record<RegionId, NpcId[]> = {
  ch1: ['zhou', 'xiaoman'],
  ch2: ['linlan'],
  ch3: ['ahai'],
};

const EXPECTED_NESTS: Record<RegionId, Array<{ id: string; species: string }>> = {
  ch1: [
    { id: 'nest:ch1:raptor', species: 'raptor' },
    { id: 'nest:ch1:dilo', species: 'dilophosaurus' },
  ],
  ch2: [
    { id: 'nest:ch2:raptor', species: 'raptor' },
    { id: 'nest:ch2:dilo', species: 'dilophosaurus' },
  ],
  ch3: [
    { id: 'nest:ch3:raptor', species: 'raptor' },
    { id: 'nest:ch3:dilo', species: 'dilophosaurus' },
  ],
};

const EXIT_INTERACTABLE: Record<RegionId, string> = {
  ch1: 'main:1:exit',
  ch2: 'main:2:exit',
  ch3: 'main:3:boat',
};

/** Anchors the art/engine/event teams rely on (see docs/v2/MAPS.md). */
const REQUIRED_ANCHORS: Record<RegionId, string[]> = {
  ch1: [
    'start', 'entry', 'jeep_wreck', 'poi-tracks', 'feeding', 'ranger', 'radio_tower', 'fence', 'paddock',
    'paddock_gate', 'yard', 'trex_lair', 'shed', 'maintenance', 'power', 'tunnel', 'exit', 'observation',
    'raptor_nest', 'dilo_nest', 'stream', 'meadow', 'herbivore_clearing', 'patrol_cache', 'supply_zone',
    'storm', 'safehouse-ranger', 'safehouse-shed', 'npc-zhou', 'npc-xiaoman', 'nest-raptor', 'nest-dilo',
    'node-grant:1', 'node-sattler:1', 'node-malcolm:1', 'node-muldoon:1',
  ],
  ch2: [
    'start', 'entry', 'parking', 'courtyard', 'front_doors', 'lobby', 'corridor', 'kitchen', 'pantry',
    'archive_room', 'lab', 'control', 'garage', 'security', 'medical', 'exit', 'power', 'supply_zone',
    'fence', 'backlot', 'survey_camp', 'radio_relay', 'west_yard', 'generator', 'service_yard', 'trex_lair',
    'safehouse-lobby', 'safehouse-security', 'npc-linlan', 'linlan', 'nest-raptor', 'nest-dilo',
    'node-grant:2', 'node-sattler:2', 'node-malcolm:2', 'node-muldoon:2',
  ],
  ch3: [
    'start', 'entry', 'perimeter_gate', 'fence', 'perimeter_fence', 'shed', 'maintenance', 'maintenance_yard',
    'lure', 'lure_station', 'power', 'breaker', 'arena', 'brawl', 'trex_lair', 'broadcast_tower',
    'radio_tower', 'dock', 'dock_office', 'gate', 'pier', 'boat', 'exit', 'shore', 'sea', 'herbivore_paddock',
    'supply_zone', 'ahai', 'ahai-dock', 'safehouse-lure', 'safehouse-dock', 'npc-ahai', 'nest-raptor',
    'nest-dilo', 'node-grant:3', 'node-sattler:3', 'node-malcolm:3', 'node-muldoon:3',
  ],
};

/** Anchors that map to dynamic-event placement (events themselves live in src/v2/content/events). */
const EVENT_ANCHOR_EXPECTATIONS: Record<RegionId, string[]> = {
  ch1: ['fence', 'supply_zone', 'storm', 'paddock', 'ranger', 'shed', 'tunnel', 'stream', 'observation', 'raptor_nest', 'dilo_nest', 'meadow', 'radio_tower'],
  ch2: ['fence', 'supply_zone', 'lobby', 'kitchen', 'control', 'lab', 'garage', 'security', 'medical', 'courtyard', 'backlot', 'service_yard', 'west_yard', 'front_doors'],
  ch3: ['fence', 'supply_zone', 'lure', 'arena', 'brawl', 'broadcast_tower', 'dock', 'gate', 'pier', 'boat', 'shore', 'sea', 'perimeter_gate', 'herbivore_paddock', 'maintenance_yard'],
};

const STRUCTURE_PROPS: Record<RegionId, string[]> = {
  ch1: [
    'ranger_station', 'maintenance_shed', 'observation_post', 'tunnel_entrance', 'jeep_wreck', 'paddock_gate',
    'fence_broken', 'electric_fence', 'paddock_sign', 'radio_tower', 'tent', 'campfire', 'explosive_barrel',
    'weapon_case', 'ammo_box', 'medkit_box', 'supply_crate', 'nest_raptor', 'nest_dilo', 'nest_herbivore',
    'mud_pool', 'tree_canopy', 'lamppost', 'floodlight', 'generator', 'breaker_box', 'truck', 'fuel_drum',
    'barricade', 'sandbag',
  ],
  ch2: [
    'vc_wall', 'vc_door', 'vc_door_locked', 'vc_pillar', 'vc_desk', 'vc_sofa', 'vc_table', 'vc_chair', 'vc_plant',
    'vc_kitchen_island', 'vc_kitchen_counter', 'vc_freezer', 'vc_control_console', 'vc_monitor_wall',
    'vc_breaker_panel', 'vc_security_desk', 'vc_lab_bench', 'vc_lab_tank', 'vc_skeleton', 'vc_crate',
    'vc_fuse_box', 'vc_emergency_light', 'vc_banner', 'vc_pantry', 'vc_computer', 'maintenance_shed',
    'radio_tower', 'tent', 'campfire', 'electric_fence', 'fence_broken', 'container', 'truck', 'explosive_barrel',
    'nest_raptor', 'nest_dilo', 'floodlight', 'lamppost', 'weapon_case', 'ammo_box', 'medkit_box', 'supply_crate',
  ],
  ch3: [
    'lure_tower', 'lure_console', 'dock_office', 'dock_pier', 'dock_boat', 'dock_crane', 'container', 'rope_coil',
    'life_ring', 'dock_gate', 'fence_gate', 'coast_rocks', 'driftwood', 'radio_tower', 'maintenance_shed', 'tent',
    'electric_fence', 'explosive_barrel', 'nest_raptor', 'nest_herbivore', 'floodlight', 'lamppost', 'vc_fuse_box',
    'vc_radio_console', 'generator', 'fuel_drum', 'truck', 'mud_pool', 'bone_pile', 'weapon_case', 'ammo_box',
    'medkit_box', 'supply_crate',
  ],
};

const ROOMS_CH2: Array<{ key: string; rect: [number, number, number, number] }> = [
  { key: 'kitchen', rect: [1388, 668, 892, 392] },
  { key: 'archive_room', rect: [2308, 668, 372, 392] },
  { key: 'lab', rect: [2708, 668, 744, 392] },
  { key: 'corridor', rect: [1388, 1088, 2064, 160] },
  { key: 'lobby', rect: [1976, 1276, 924, 636] },
  { key: 'medical', rect: [1388, 1276, 560, 294] },
  { key: 'security', rect: [1388, 1598, 560, 314] },
  { key: 'control', rect: [2928, 1276, 524, 294] },
  { key: 'garage', rect: [2928, 1598, 524, 314] },
];

/** Valid containers for each cache kind (auto-placed next to the cache coordinate). */
const CACHE_CONTAINERS: Record<string, string[]> = {
  weapon: ['weapon_case'],
  ammo: ['ammo_box'],
  material: ['supply_crate'],
  supplies: ['medkit_box', 'supply_crate'],
};

const ALLOWED_SUPPLY_ITEMS = ['medkit', 'battery', 'decoy', 'trap', 'part_barricade', 'part_light', 'emergency_syringe'];
const REQUIRED_SUPPLY_ITEMS = ['medkit', 'battery', 'decoy', 'trap', 'part_barricade', 'part_light'];

/* ========================================================================== */
/*  1. sizes + validateMap                                                    */
/* ========================================================================== */

describe('maps — sizes and validateMap', () => {
  it('exports all three regions with the exact contract dimensions', () => {
    expect(Object.keys(MAPS).sort()).toEqual([...REGION_IDS].sort());
    for (const region of REGION_IDS) {
      const map = MAPS[region];
      expect(map.id).toBe(region);
      expect(map.chapter).toBe(CHAPTER_OF[region]);
      expect({ width: map.width, height: map.height }).toEqual(EXPECTED_SIZE[region]);
      expect(map.title.length).toBeGreaterThan(0);
    }
  });

  for (const region of REGION_IDS) {
    it(`${region}: validateMap passes with zero issues`, () => {
      const result = validateMap(MAPS[region]);
      expect(result.issues).toEqual([]);
      expect(result.ok).toBe(true);
      expect(result.stats.props).toBe(MAPS[region].props.length);
      expect(result.stats.obstacles).toBe(MAPS[region].obstacles.length);
    });
  }
});

/* ========================================================================== */
/*  2. required interactables & narrative contract                            */
/* ========================================================================== */

describe('maps — required interactables', () => {
  for (const region of REGION_IDS) {
    const chapter = CHAPTER_OF[region];
    const map = MAPS[region];
    const required = requiredMapInteractables(chapter);

    it(`${region}: every requiredMapInteractables(${chapter}) id is present exactly once`, () => {
      const ids = map.interactables.map((i) => i.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of required) {
        expect(ids.filter((x) => x === id), `${region}: ${id}`).toHaveLength(1);
      }
      // No surprise interaction ids beyond the required set and marker-only POIs.
      const extra = ids.filter((id) => !required.includes(id));
      expect(extra.every((id) => id.startsWith('poi:'))).toBe(true);
      expect(extra.length).toBeGreaterThanOrEqual(4);
      expect(extra.length).toBeLessThanOrEqual(12);
      for (const it of map.interactables) {
        if (it.id.startsWith('poi:')) {
          expect(it.markerOnly).toBe(true);
          expect(it.kind).toBe('poi');
        } else {
          expect(it.markerOnly).not.toBe(true);
          expect(it.label, `${it.id} label`).toBeTruthy();
        }
      }
    });

    it(`${region}: ids cover every archive, log, node and side-quest target for the chapter`, () => {
      const ids = new Set(map.interactables.map((i) => i.id));
      for (const arc of ARCHIVE_IDS.filter((a) => a.startsWith(`ch${chapter}-`))) expect(ids.has(`archive:${arc}`)).toBe(true);
      for (const log of LOG_IDS.filter((l) => l.startsWith(`log:ch${chapter}:`))) expect(ids.has(log)).toBe(true);
      for (const c of CHARACTER_IDS) expect(ids.has(nodeId(c, chapter))).toBe(true);
      const questIds = SIDE_QUEST_IDS.filter((q) => q.startsWith(`sq-ch${chapter}-`));
      expect(questIds).toHaveLength(3);
      for (const q of questIds) {
        for (const t of QUEST_TARGETS[q]!) if (t.startsWith('sq:')) expect(ids.has(t), `${q} target ${t}`).toBe(true);
      }
    });

    it(`${region}: interactable kinds match their id namespaces and main order is narrative order`, () => {
      for (const it of map.interactables) {
        if (it.id.startsWith('main:')) expect(['main', 'exit']).toContain(it.kind);
        else if (it.id.startsWith('archive:')) expect(it.kind).toBe('archive');
        else if (it.id.startsWith('log:')) expect(it.kind).toBe('log');
        else if (it.id.startsWith('node:')) expect(it.kind).toBe('node');
        else if (it.id.startsWith('sq:')) expect(it.kind).toBe('quest');
        else expect(it.kind).toBe('poi');
      }
      const mainInMap = map.interactables.filter((i) => i.id.startsWith('main:')).map((i) => i.id);
      expect(mainInMap).toEqual(MAIN_INTERACTABLES[chapter]);
      // Main interactables carry an explicit prompt; exits are at the chapter end.
      for (const id of MAIN_INTERACTABLES[chapter]!) {
        const it = map.interactables.find((i) => i.id === id)!;
        expect(it.prompt, `${id} prompt`).toBeTruthy();
        expect(it.radius ?? 90).toBeGreaterThanOrEqual(70);
        expect(it.radius ?? 90).toBeLessThanOrEqual(100);
      }
      const exit = map.interactables.find((i) => i.id === EXIT_INTERACTABLE[region])!;
      expect(exit.kind).toBe('exit');
      expect(map.anchors!.exit).toEqual({ x: exit.x, y: exit.y });
    });

    it(`${region}: every interactable has a matching anchor and is clear of obstacles`, () => {
      for (const it of map.interactables) {
        const anchorKey = it.id.startsWith('node:') ? `node-${it.id.slice(5)}` : it.id;
        const anchor = map.anchors![anchorKey];
        expect(anchor, `${it.id} anchor (${anchorKey})`).toEqual({ x: it.x, y: it.y });
        clearObstacle(map, `interactable ${it.id}`, it.x, it.y, 18);
        expect(it.x).toBeGreaterThan(20);
        expect(it.y).toBeGreaterThan(20);
        expect(it.x).toBeLessThan(map.width - 20);
        expect(it.y).toBeLessThan(map.height - 20);
      }
    });
  }
});

/* ========================================================================== */
/*  3. safehouses, NPCs, nests                                                */
/* ========================================================================== */

describe('maps — safehouses, NPCs, nests', () => {
  for (const region of REGION_IDS) {
    const chapter = CHAPTER_OF[region];
    const map = MAPS[region];

    it(`${region}: safehouses match SAFEHOUSE_IDS with names and 90u doors`, () => {
      const expected = EXPECTED_SAFEHOUSES[region];
      expect(map.safehouses.map((s) => s.id)).toEqual(expected.map((e) => e.id));
      expect(map.safehouses.map((s) => s.id)).toEqual(SAFEHOUSE_IDS.filter((id) => id.startsWith(region)));
      for (const exp of expected) {
        const s = map.safehouses.find((x) => x.id === exp.id)!;
        expect(s.name, `${exp.id} name`).toContain(exp.namePart);
        expect(s.radius).toBe(90);
        expect(typeof s.doorX).toBe('number');
        expect(typeof s.doorY).toBe('number');
        clearObstacle(map, `safehouse ${s.id}`, s.x, s.y, 22);
        clearObstacle(map, `safehouse door ${s.id}`, s.doorX!, s.doorY!, 22);
        // Every safehouse has at least one nearby light so it is findable at night.
        const nearestLight = Math.min(...map.lights.map((l) => Math.hypot(l.x - s.x, l.y - s.y)));
        expect(nearestLight, `${s.id} nearest light`).toBeLessThanOrEqual(320);
      }
    });

    it(`${region}: NPC placement matches NPC_CHAPTER and is interactive/reachable`, () => {
      const expected = EXPECTED_NPCS[region];
      expect(map.npcs.map((n) => n.id).sort()).toEqual([...expected].sort());
      for (const [npcId, ch] of Object.entries(NPC_CHAPTER)) {
        if (ch === chapter) expect(map.npcs.some((n) => n.id === npcId)).toBe(true);
        else expect(map.npcs.some((n) => n.id === npcId)).toBe(false);
      }
      for (const n of map.npcs) {
        expect(NPC_IDS).toContain(n.id);
        clearObstacle(map, `npc ${n.id}`, n.x, n.y, 22);
        expect(map.anchors![`npc-${n.id}`]).toEqual({ x: n.x, y: n.y });
        expect(typeof n.facing).toBe('number');
        reachableWithin(region, `npc:${n.id}`, n.x, n.y);
      }
      // NPC-specific anchors the engine/content reference.
      if (region === 'ch2') expect(map.anchors!.linlan).toEqual({ x: map.npcs[0]!.x, y: map.npcs[0]!.y });
      if (region === 'ch3') expect(map.anchors!.ahai).toEqual({ x: map.npcs[0]!.x, y: map.npcs[0]!.y });
    });

    it(`${region}: nests match the design (raptor + dilo) and are reachable`, () => {
      const expected = EXPECTED_NESTS[region];
      expect(map.nests.map((n) => n.id)).toEqual(expected.map((e) => e.id));
      for (const exp of expected) {
        const n = map.nests.find((x) => x.id === exp.id)!;
        expect(n.species).toBe(exp.species);
        expect(n.radius).toBeGreaterThanOrEqual(140);
        expect(n.label.length).toBeGreaterThan(0);
        clearObstacle(map, `nest ${n.id}`, n.x, n.y, 30);
        reachableWithin(region, `nest ${n.id}`, n.x, n.y, 100);
      }
      expect(map.anchors!['nest-raptor']).toEqual({ x: map.nests[0]!.x, y: map.nests[0]!.y });
      expect(map.anchors!['nest-dilo']).toEqual({ x: map.nests[1]!.x, y: map.nests[1]!.y });
    });

    it(`${region}: entry point is sensible and unblocked`, () => {
      const e = map.entry;
      clearObstacle(map, 'entry', e.x, e.y, 24);
      expect(typeof e.facing).toBe('number');
      expect(gridFor(region).entryBlocked).toBe(false);
      if (region === 'ch1') {
        // Near the jeep wreck in the south-west.
        expect(e.x).toBeLessThan(800);
        expect(e.y).toBeGreaterThan(2000);
        expect(Math.hypot(e.x - map.anchors!.jeep_wreck!.x, e.y - map.anchors!.jeep_wreck!.y)).toBeLessThan(350);
      } else if (region === 'ch2') {
        // At the visitor-center approach, south of the lobby front doors.
        expect(e.y).toBeGreaterThan(2300);
        expect(Math.abs(e.x - map.anchors!.front_doors!.x)).toBeLessThan(220);
        expect(e.y).toBeGreaterThan(map.anchors!.front_doors!.y);
      } else {
        // Just west of the perimeter gate.
        expect(e.x).toBeLessThan(700);
        expect(Math.abs(e.y - map.anchors!.perimeter_gate!.y)).toBeLessThan(120);
      }
    });
  }
});

/* ========================================================================== */
/*  4. props, obstacles, hide zones, lights                                   */
/* ========================================================================== */

describe('maps — props, obstacles, hide zones, lights', () => {
  for (const region of REGION_IDS) {
    const map = MAPS[region];

    it(`${region}: 250–400 props using only PROP_KEYS, with foreground/ground layering`, () => {
      expect(map.props.length).toBeGreaterThanOrEqual(250);
      expect(map.props.length).toBeLessThanOrEqual(400);
      for (const p of map.props) {
        expect(PROP_KEY_SET.has(p.key), `unknown prop key ${p.key}`).toBe(true);
        expect(Number.isFinite(p.x)).toBe(true);
        expect(Number.isFinite(p.y)).toBe(true);
        expect(p.x).toBeGreaterThanOrEqual(-20);
        expect(p.y).toBeGreaterThanOrEqual(-20);
        expect(p.x).toBeLessThanOrEqual(map.width + 20);
        expect(p.y).toBeLessThanOrEqual(map.height + 20);
        if (p.height !== undefined) expect(p.height).toBeGreaterThan(0);
        if (p.alpha !== undefined) {
          expect(p.alpha).toBeGreaterThan(0);
          expect(p.alpha).toBeLessThanOrEqual(1);
        }
        if (p.layer !== undefined) expect(['ground', 'normal', 'foreground']).toContain(p.layer);
      }
      const fg = map.props.filter((p) => p.layer === 'foreground');
      const ground = map.props.filter((p) => p.layer === 'ground');
      expect(fg.length, 'foreground props').toBeGreaterThanOrEqual(12);
      expect(ground.length, 'ground-layer props').toBeGreaterThanOrEqual(4);
      // Foreground props are translucent canopies/vines (never opaque walls).
      for (const p of fg) expect(['tree_canopy', 'tree_large', 'vines']).toContain(p.key);
      for (const p of ground) expect(['mud_pool', 'dock_pier', 'coast_rocks']).toContain(p.key);
      // Structural vocabulary required for this region is present.
      const keys = new Set(map.props.map((p) => p.key));
      for (const key of STRUCTURE_PROPS[region]) expect(keys.has(key as never), `${region} missing prop ${key}`).toBe(true);
    });

    it(`${region}: 120–220 obstacles with sizes, kinds, sight flags and bounds`, () => {
      expect(map.obstacles.length).toBeGreaterThanOrEqual(120);
      expect(map.obstacles.length).toBeLessThanOrEqual(220);
      for (const o of map.obstacles) {
        expect(o.w).toBeGreaterThan(0);
        expect(o.h).toBeGreaterThan(0);
        expect(o.x).toBeGreaterThanOrEqual(0);
        expect(o.y).toBeGreaterThanOrEqual(0);
        expect(o.x + o.w).toBeLessThanOrEqual(map.width);
        expect(o.y + o.h).toBeLessThanOrEqual(map.height);
        const kind = o.kind ?? 'solid';
        expect(['solid', 'destructible', 'fence', 'low']).toContain(kind);
        expect(typeof o.sight, `${o.tag ?? kind} sight`).toBe('boolean');
        if (kind === 'fence' || kind === 'low') expect(o.sight).toBe(false);
        if (['ranger-station', 'maintenance-shed', 'vc-wall', 'forest', 'tunnel', 'observation-post', 'dock-office', 'container', 'truck', 'rock', 'boulder'].includes(o.tag ?? '')) {
          expect(o.sight, `${o.tag} should block sight`).toBe(true);
        }
      }
      const solid = map.obstacles.filter((o) => (o.kind ?? 'solid') === 'solid');
      expect(solid.length).toBeGreaterThanOrEqual(80);
    });

    it(`${region}: electric fences exist (kind fence / tag electric) and are not the only barrier`, () => {
      const electric = map.obstacles.filter((o) => o.kind === 'fence' && o.tag === 'electric');
      expect(electric.length).toBeGreaterThanOrEqual(2);
      for (const o of electric) {
        expect(o.sight).toBe(false);
      }
      // Not all obstacles are fences — there are real buildings/rocks/cover too.
      expect(map.obstacles.length - electric.length).toBeGreaterThanOrEqual(60);
    });

    it(`${region}: hide zones are in bounds, near cover, and not buried inside obstacles`, () => {
      expect(map.hideZones.length).toBeGreaterThanOrEqual(12);
      expect(map.hideZones.length).toBeLessThanOrEqual(28);
      for (const h of map.hideZones) {
        expect(['grass', 'shadow']).toContain(h.kind);
        expect(h.w).toBeGreaterThanOrEqual(80);
        expect(h.h).toBeGreaterThanOrEqual(50);
        expect(h.x).toBeGreaterThanOrEqual(0);
        expect(h.y).toBeGreaterThanOrEqual(0);
        expect(h.x + h.w).toBeLessThanOrEqual(map.width);
        expect(h.y + h.h).toBeLessThanOrEqual(map.height);
        const cx = h.x + h.w / 2;
        const cy = h.y + h.h / 2;
        expect(obstacleAt(map, cx, cy, 12), `hide zone at ${h.x},${h.y} buried in obstacle`).toBeUndefined();
        // Close to some cover/prop (within ~260u) so it reads as cover.
        const near = map.props.some(
          (p) => ['bush', 'fern', 'tree_large', 'tree_canopy', 'dead_tree', 'palm', 'boulder', 'rock_cluster', 'fallen_log', 'grass_clump', 'mud_pool', 'bone_pile', 'nest_raptor', 'vc_plant', 'vc_crate', 'vc_pantry', 'vc_kitchen_counter', 'vc_kitchen_island', 'vc_sofa', 'supply_crate', 'tent', 'barricade', 'sandbag', 'container', 'truck'].includes(p.key) && Math.hypot(p.x - cx, p.y - cy) < 260,
        );
        expect(near, `hide zone at ${h.x},${h.y} lacks nearby cover`).toBe(true);
      }
      expect(map.hideZones.some((h) => h.kind === 'grass')).toBe(true);
      expect(map.hideZones.some((h) => h.kind === 'shadow')).toBe(true);
    });

    it(`${region}: lights cover safehouses, facilities and the night route`, () => {
      expect(map.lights.length).toBeGreaterThanOrEqual(14);
      expect(map.lights.length).toBeLessThanOrEqual(40);
      const kinds = new Set(map.lights.map((l) => l.kind));
      for (const l of map.lights) {
        expect(l.x).toBeGreaterThanOrEqual(0);
        expect(l.y).toBeGreaterThanOrEqual(0);
        expect(l.x).toBeLessThanOrEqual(map.width);
        expect(l.y).toBeLessThanOrEqual(map.height);
        expect(l.radius ?? 240).toBeGreaterThanOrEqual(120);
        expect(l.color).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
      expect(kinds.has('lamp') || kinds.has('facility')).toBe(true);
      expect(kinds.has('emergency')).toBe(true);
      // Every safehouse door has light within 320u (checked above too).
      for (const s of map.safehouses) {
        const d = Math.min(...map.lights.map((l) => Math.hypot(l.x - s.doorX!, l.y - s.doorY!)));
        expect(d, `${s.id} door light`).toBeLessThanOrEqual(320);
      }
    });
  }
});

/* ========================================================================== */
/*  5. walkability & clearance (grid BFS)                                     */
/* ========================================================================== */

describe('maps — walkability: entry reaches every interactable, cache, NPC, safehouse, nest and POI anchor', () => {
  for (const region of REGION_IDS) {
    const map = MAPS[region];

    it(`${region}: all interactables (main, archives, logs, nodes, quests, POIs) are reachable from entry`, () => {
      for (const it of map.interactables) reachableWithin(region, `interactable ${it.id}`, it.x, it.y);
    });

    it(`${region}: all caches are reachable from entry`, () => {
      for (const c of map.caches) reachableWithin(region, `cache ${c.id}`, c.x, c.y);
    });

    it(`${region}: all safehouses (door), NPCs and nests are reachable from entry`, () => {
      for (const s of map.safehouses) reachableWithin(region, `safehouse door ${s.id}`, s.doorX ?? s.x, s.doorY ?? s.y);
      for (const n of map.npcs) reachableWithin(region, `npc ${n.id}`, n.x, n.y);
      for (const n of map.nests) reachableWithin(region, `nest ${n.id}`, n.x, n.y, 100);
    });

    it(`${region}: every non-obstacle anchor (buildings, rooms, zones, landmarks) is reachable`, () => {
      for (const [name, p] of Object.entries(map.anchors ?? {})) {
        if (map.obstacles.some((o) => p.x >= o.x && p.x <= o.x + o.w && p.y >= o.y && p.y <= o.y + o.h)) continue; // building centre markers
        reachableWithin(region, `anchor ${name}`, p.x, p.y, 120);
      }
    });
  }

  it('ch2: every visitor-center room is reachable and anchored inside its floor rect', () => {
    const map = MAPS.ch2;
    for (const { key, rect } of ROOMS_CH2) {
      const [x, y, w, h] = rect;
      const a = map.anchors![key]!;
      expect(a, `ch2 anchor ${key}`).toBeDefined();
      expect(a.x, `${key} anchor x`).toBeGreaterThanOrEqual(x);
      expect(a.x, `${key} anchor x`).toBeLessThanOrEqual(x + w);
      expect(a.y, `${key} anchor y`).toBeGreaterThanOrEqual(y);
      expect(a.y, `${key} anchor y`).toBeLessThanOrEqual(y + h);
      clearObstacle(map, `room anchor ${key}`, a.x, a.y, 12);
      reachableWithin('ch2', `room ${key}`, a.x, a.y);
    }
    // Door openings are truly open in collision (no obstacle spans these gaps).
    const gaps: Array<[string, number, number]> = [
      ['kitchen door', 1940, 1074],
      ['archive door', 2490, 1074],
      ['lab door', 3010, 1074],
      ['medical door', 1630, 1262],
      ['lobby↔corridor opening', 2390, 1262],
      ['control door', 3130, 1262],
      ['security door', 1962, 1780],
      ['lobby↔garage door', 2914, 1790],
      ['control↔garage door', 3230, 1584],
      ['front doors', 2440, 1926],
      ['garage door', 3220, 1926],
    ];
    for (const [label, x, y] of gaps) {
      expect(obstacleAt(map, x, y, 14), `${label} at ${x},${y} is blocked`).toBeUndefined();
    }
    // Building shell has real wall obstacles + overlay props.
    expect(map.obstacles.filter((o) => o.tag === 'vc-wall').length).toBeGreaterThanOrEqual(20);
    expect(map.props.filter((p) => p.key === 'vc_wall').length).toBeGreaterThanOrEqual(25);
    expect(map.props.filter((p) => p.key === 'vc_door').length).toBeGreaterThanOrEqual(8);
    // Room floors are inside the outer footprint x 1360–3480, y 640–1940.
    for (const { key, rect } of ROOMS_CH2) {
      const [x, y, w, h] = rect;
      expect(x, `${key} inside shell`).toBeGreaterThanOrEqual(1360);
      expect(y).toBeGreaterThanOrEqual(640);
      expect(x + w).toBeLessThanOrEqual(3480);
      expect(y + h).toBeLessThanOrEqual(1940);
    }
  });

  it('ch1: paddock gate is closed while the broken south gap is walkable', () => {
    const map = MAPS.ch1;
    expect(obstacleAt(map, 2140, 1064, 14), 'paddock gate should be closed').toBeDefined();
    for (const x of [2820, 2900, 2980]) {
      expect(obstacleAt(map, x, 1064, 14), `broken gap at x=${x} should be open`).toBeUndefined();
    }
    // The paddock interior is reachable (through the broken gap) — its POI and caches are reachable.
    reachableWithin('ch1', 'paddock POI', map.anchors!.paddock!.x, map.anchors!.paddock!.y);
  });

  it('ch3: arena gates and the south opening are open; main:3:gate is non-blocking', () => {
    const map = MAPS.ch3;
    expect(obstacleAt(map, 2234, 1600, 12), 'arena west gate').toBeUndefined();
    expect(obstacleAt(map, 3286, 1690, 12), 'arena east gate').toBeUndefined();
    expect(obstacleAt(map, 2760, 1914, 12), 'arena south opening').toBeUndefined();
    expect(obstacleAt(map, 2760, 2000, 12), 'south approach').toBeUndefined();
    // Gate interactable is not buried in an obstacle and the boat beyond it is reachable.
    const gate = map.interactables.find((i) => i.id === 'main:3:gate')!;
    clearObstacle(map, 'main:3:gate', gate.x, gate.y, 18);
    const boat = map.interactables.find((i) => i.id === 'main:3:boat')!;
    clearObstacle(map, 'main:3:boat', boat.x, boat.y, 18);
    reachableWithin('ch3', 'main:3:boat', boat.x, boat.y);
    // Pier walkway is free of obstacles between gate and boat.
    for (let x = 4160; x <= 4620; x += 60) {
      expect(obstacleAt(map, x, 2150, 12), `pier walkway at x=${x}`).toBeUndefined();
    }
  });
});

/* ========================================================================== */
/*  6. spacing & containment                                                  */
/* ========================================================================== */

describe('maps — POI spacing and containment', () => {
  for (const region of REGION_IDS) {
    const map = MAPS[region];

    it(`${region}: no interactable/cache/NPC/safehouse/entry/nest/spawn is inside an obstacle`, () => {
      clearObstacle(map, 'entry', map.entry.x, map.entry.y, 24);
      for (const it of map.interactables) clearObstacle(map, `interactable ${it.id}`, it.x, it.y, 18);
      for (const c of map.caches) clearObstacle(map, `cache ${c.id}`, c.x, c.y, 16);
      for (const n of map.npcs) clearObstacle(map, `npc ${n.id}`, n.x, n.y, 22);
      for (const s of map.safehouses) {
        clearObstacle(map, `safehouse ${s.id}`, s.x, s.y, 22);
        clearObstacle(map, `safehouse door ${s.id}`, s.doorX!, s.doorY!, 22);
      }
      for (const n of map.nests) clearObstacle(map, `nest ${n.id}`, n.x, n.y, 30);
      for (const s of map.spawns) {
        const r = s.species === 'trex' ? 60 : s.species === 'brachiosaurus' ? 40 : 26;
        clearObstacle(map, `spawn ${s.id}`, s.x, s.y, r);
      }
    });

    it(`${region}: hotspot spacing avoids ambiguous interaction targets`, () => {
      const pts: Array<{ id: string; x: number; y: number; kind: 'inter' | 'cache' | 'npc' | 'sh' }> = [];
      for (const it of map.interactables) pts.push({ id: it.id, x: it.x, y: it.y, kind: 'inter' });
      for (const c of map.caches) pts.push({ id: c.id, x: c.x, y: c.y, kind: 'cache' });
      for (const n of map.npcs) pts.push({ id: `npc:${n.id}`, x: n.x, y: n.y, kind: 'npc' });
      for (const s of map.safehouses) pts.push({ id: `sh:${s.id}`, x: s.doorX!, y: s.doorY!, kind: 'sh' });
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const a = pts[i]!;
          const b = pts[j]!;
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          let min = 42;
          if (a.kind === 'inter' && b.kind === 'inter') min = 50;
          else if ((a.kind === 'inter' && b.kind === 'npc') || (b.kind === 'inter' && a.kind === 'npc')) min = 55;
          expect(d, `${region}: ${a.id} (${a.x},${a.y}) ~ ${b.id} (${b.x},${b.y}) = ${d.toFixed(0)} < ${min}`).toBeGreaterThanOrEqual(min);
        }
      }
    });

    it(`${region}: explosive barrels are 2–4, clear of POIs/caches/obstacles/other props`, () => {
      const barrels = map.props.filter((p) => p.key === 'explosive_barrel');
      expect(barrels.length).toBeGreaterThanOrEqual(2);
      expect(barrels.length).toBeLessThanOrEqual(4);
      for (const b of barrels) {
        expect(obstacleAt(map, b.x, b.y, 20), `barrel (${b.x},${b.y}) inside obstacle`).toBeUndefined();
        for (const it of map.interactables) {
          expect(Math.hypot(it.x - b.x, it.y - b.y), `barrel (${b.x},${b.y}) near ${it.id}`).toBeGreaterThanOrEqual(60);
        }
        for (const c of map.caches) {
          expect(Math.hypot(c.x - b.x, c.y - b.y), `barrel (${b.x},${b.y}) near cache ${c.id}`).toBeGreaterThanOrEqual(55);
        }
        for (const p of map.props) {
          if (p === b) continue;
          expect(Math.hypot(p.x - b.x, p.y - b.y), `barrel (${b.x},${b.y}) overlaps prop ${p.key}`).toBeGreaterThanOrEqual(36);
        }
      }
    });
  }
});

/* ========================================================================== */
/*  7. caches & obtainable gear                                               */
/* ========================================================================== */

describe('maps — caches: every weapon, ammo type, material and consumable obtainable', () => {
  for (const region of REGION_IDS) {
    const map = MAPS[region];

    it(`${region}: cache payloads are well-formed single-purpose caches with container props`, () => {
      const ids = map.caches.map((c) => c.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(map.caches.length).toBeGreaterThanOrEqual(30);
      expect(map.caches.length).toBeLessThanOrEqual(45);
      // Design target: 60–120 interaction/pickup points per map.
      const picks = map.interactables.length + map.caches.length;
      expect(picks).toBeGreaterThanOrEqual(60);
      expect(picks).toBeLessThanOrEqual(120);
      for (const c of map.caches) {
        expect(c.id.startsWith(`ch${map.chapter}-`), `${c.id} prefix`).toBe(true);
        expect(c.label, `${c.id} label`).toBeTruthy();
        expect(['weapon', 'ammo', 'supplies', 'material']).toContain(c.kind);
        const containers = CACHE_CONTAINERS[c.kind]!;
        expect(
          map.props.some((p) => containers.includes(p.key) && Math.hypot(p.x - c.x, p.y - c.y) <= 32),
          `${c.id}: no ${containers.join('/')} prop within 32u`,
        ).toBe(true);
        if (c.kind === 'weapon') {
          expect(WEAPON_IDS).toContain(c.weapon!);
          expect(WEAPONS[c.weapon!]).toBeDefined();
          expect(c.ammo).toBeUndefined();
          expect(c.material).toBeUndefined();
          expect(c.items).toBeUndefined();
        } else if (c.kind === 'ammo') {
          expect(AMMO_IDS).toContain(c.ammo!);
          expect(AMMO[c.ammo!]).toBeDefined();
          expect(Number.isInteger(c.ammoAmount)).toBe(true);
          expect(c.ammoAmount!).toBeGreaterThan(0);
          expect(c.ammoAmount!).toBeLessThanOrEqual(AMMO[c.ammo!]!.reserveMax);
          expect(c.weapon).toBeUndefined();
          expect(c.material).toBeUndefined();
          expect(c.items).toBeUndefined();
        } else if (c.kind === 'material') {
          expect(MATERIAL_IDS).toContain(c.material!);
          expect(MATERIALS[c.material!]).toBeDefined();
          expect(Number.isInteger(c.materialAmount)).toBe(true);
          expect(c.materialAmount!).toBeGreaterThanOrEqual(1);
          expect(c.materialAmount!).toBeLessThanOrEqual(3);
          expect(c.weapon).toBeUndefined();
          expect(c.ammo).toBeUndefined();
          expect(c.items).toBeUndefined();
        } else {
          const items = c.items ?? {};
          const entries = Object.entries(items);
          expect(entries.length).toBeGreaterThan(0);
          for (const [k, v] of entries) {
            expect(ALLOWED_SUPPLY_ITEMS).toContain(k);
            expect(Number.isInteger(v)).toBe(true);
            expect(v!).toBeGreaterThan(0);
          }
          expect(c.weapon).toBeUndefined();
          expect(c.ammo).toBeUndefined();
          expect(c.material).toBeUndefined();
        }
      }
    });

    it(`${region}: all 6 weapons, all 5 ammo types and all 5 materials are obtainable in this region`, () => {
      const weapons = map.caches.filter((c) => c.kind === 'weapon');
      for (const w of WEAPON_IDS) {
        expect(weapons.some((c) => c.weapon === w), `${region}: weapon ${w}`).toBe(true);
      }
      // stun is a tool-slot weapon pickup with a clear label.
      const stun = weapons.find((c) => c.weapon === 'stun')!;
      expect(stun.label).toMatch(/电击器/);
      // Ranged weapons keep their ammo in the same region, reasonably close by.
      for (const c of weapons) {
        const w = WEAPONS[c.weapon!]!;
        if (!w.ammoId) continue;
        const ammoCaches = map.caches.filter((x) => x.kind === 'ammo' && x.ammo === w.ammoId);
        expect(ammoCaches.length, `${region}: ammo for ${c.weapon}`).toBeGreaterThanOrEqual(1);
        const nearest = Math.min(...ammoCaches.map((a) => Math.hypot(a.x - c.x, a.y - c.y)));
        expect(nearest, `${region}: ${c.weapon} ammo within 700u of weapon cache ${c.id}`).toBeLessThanOrEqual(700);
      }
      for (const a of AMMO_IDS) {
        expect(map.caches.some((c) => c.kind === 'ammo' && c.ammo === a), `${region}: ammo ${a}`).toBe(true);
      }
      for (const m of MATERIAL_IDS) {
        expect(map.caches.some((c) => c.kind === 'material' && c.material === m), `${region}: material ${m}`).toBe(true);
      }
    });

    it(`${region}: supplies include medkits, batteries, decoys, traps and crafted parts in sane amounts`, () => {
      const supplies = map.caches.filter((c) => c.kind === 'supplies');
      const totals: Record<string, number> = {};
      for (const c of supplies) for (const [k, v] of Object.entries(c.items ?? {})) totals[k] = (totals[k] ?? 0) + v!;
      for (const k of REQUIRED_SUPPLY_ITEMS) expect(totals[k] ?? 0, `${region}: supply item ${k}`).toBeGreaterThanOrEqual(1);
      expect(totals.medkit ?? 0).toBeGreaterThanOrEqual(3);
      expect(totals.medkit ?? 0).toBeLessThanOrEqual(6);
      expect(totals.battery ?? 0).toBeGreaterThanOrEqual(2);
      expect(totals.battery ?? 0).toBeLessThanOrEqual(4);
      expect(totals.trap ?? 0).toBeLessThanOrEqual(3);
      expect(totals.decoy ?? 0).toBeLessThanOrEqual(3);
      expect(totals.part_barricade ?? 0).toBeLessThanOrEqual(2);
      expect(totals.part_light ?? 0).toBeLessThanOrEqual(2);
      // Crafted parts are a bonus, never the only way forward.
      expect(totals.emergency_syringe ?? 0).toBe(0);
    });
  }

  it('all six weapons and every ammo type are available across the whole game', () => {
    const all = REGION_IDS.flatMap((r) => MAPS[r].caches);
    for (const w of WEAPON_IDS) {
      expect(all.some((c) => c.kind === 'weapon' && c.weapon === w), `weapon ${w} somewhere`).toBe(true);
    }
    for (const a of AMMO_IDS) expect(all.some((c) => c.kind === 'ammo' && c.ammo === a)).toBe(true);
    for (const m of MATERIAL_IDS) expect(all.some((c) => c.kind === 'material' && c.material === m)).toBe(true);
    const itemSet = new Set<string>();
    for (const c of all) for (const k of Object.keys(c.items ?? {})) itemSet.add(k);
    for (const k of CONSUMABLE_IDS) expect(itemSet.has(k), `item ${k}`).toBe(true);
    // Emergency syringes are crafted at a workbench (never placed as cache loot).
    expect(itemSet.has('emergency_syringe')).toBe(false);
    // Generous but not excessive: ~110–130 caches over the campaign.
    expect(all.length).toBeGreaterThanOrEqual(100);
    expect(all.length).toBeLessThanOrEqual(135);
  });
});

/* ========================================================================== */
/*  8. T-Rex bosses & other spawns                                            */
/* ========================================================================== */

describe('maps — T-Rex bosses and ambient/patrol dinosaurs', () => {
  for (const region of REGION_IDS) {
    const map = MAPS[region];
    const trex = map.spawns.filter((s) => s.species === 'trex');

    it(`${region}: exactly one T-Rex boss with a valid route, phases and clearances`, () => {
      expect(trex).toHaveLength(1);
      const boss = trex[0]!;
      expect(boss.behavior).toBe('boss');
      expect(boss.id).toBe(`${region}-trex`);
      expect(boss.radius).toBeGreaterThanOrEqual(500);
      expect(boss.waypoints!.length).toBeGreaterThanOrEqual(8);
      clearObstacle(map, `boss spawn ${boss.id}`, boss.x, boss.y, 60);
      for (const wp of boss.waypoints!) {
        expect(wp.x).toBeGreaterThan(40);
        expect(wp.y).toBeGreaterThan(40);
        expect(wp.x).toBeLessThan(map.width - 40);
        expect(wp.y).toBeLessThan(map.height - 40);
        clearObstacle(map, `boss ${boss.id} waypoint`, wp.x, wp.y, 62);
      }
      // Waypoints stay within the leash radius of the spawn (plus slack for the route loop).
      for (const wp of boss.waypoints!) {
        expect(Math.hypot(wp.x - boss.x, wp.y - boss.y), `boss ${boss.id} wp leash`).toBeLessThanOrEqual(boss.radius! + 160);
      }
      // The route is contiguous (each leg is a short hop, so A* between waypoints stays local).
      for (let i = 0; i < boss.waypoints!.length - 1; i++) {
        const a = boss.waypoints![i]!;
        const b = boss.waypoints![i + 1]!;
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThanOrEqual(520);
      }
      if (region === 'ch1') expect(boss.phases).toContain('night');
      if (region === 'ch2') expect(boss.phases).toContain('night');
      if (region === 'ch3') {
        expect(boss.phases).toContain('predawn');
        expect(boss.phases).toContain('dawn');
      }
    });

    it(`${region}: non-boss spawns have sane behaviour, groups, phases and clear waypoints`, () => {
      const others = map.spawns.filter((s) => s.species !== 'trex');
      expect(others.length).toBeGreaterThanOrEqual(5);
      const ids = map.spawns.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      const groupSpecies = new Map<string, string>();
      for (const s of others) {
        expect(['ambient', 'patrol', 'hunt']).toContain(s.behavior);
        expect(DINO_SPECIES).toContain(s.species);
        expect(s.radius, `${s.id} radius`).toBeGreaterThan(0);
        expect(Number.isFinite(s.x)).toBe(true);
        expect(Number.isFinite(s.y)).toBe(true);
        const r = s.species === 'brachiosaurus' ? 40 : 26;
        clearObstacle(map, `spawn ${s.id}`, s.x, s.y, r);
        for (const wp of s.waypoints ?? []) {
          expect(wp.x).toBeGreaterThan(20);
          expect(wp.y).toBeGreaterThan(20);
          expect(wp.x).toBeLessThan(map.width - 20);
          expect(wp.y).toBeLessThan(map.height - 20);
          clearObstacle(map, `waypoint ${s.id}`, wp.x, wp.y, 26);
        }
        if (s.group) {
          const prev = groupSpecies.get(s.group);
          if (prev) expect(s.species, `group ${s.group} species mismatch`).toBe(prev);
          else groupSpecies.set(s.group, s.species);
        }
        if (s.phases) {
          for (const ph of s.phases) expect(['day', 'dusk', 'night', 'predawn', 'dawn']).toContain(ph);
        }
      }
      // At least one hunter and one ambient/patrol group per map.
      expect(others.some((s) => s.behavior === 'hunt')).toBe(true);
      expect(others.some((s) => s.behavior === 'ambient' || s.behavior === 'patrol')).toBe(true);
    });
  }

  it('ch1: T-Rex exits the paddock through the broken south gap toward the yard and maintenance shed', () => {
    const map = MAPS.ch1;
    const boss = map.spawns.find((s) => s.id === 'ch1-trex')!;
    const wps = boss.waypoints!;
    // Starts inside the paddock (fence interior y < 1050).
    expect(wps.some((w) => w.y < 1050 && w.x > 1600 && w.x < 3080)).toBe(true);
    // Crosses the broken gap (x 2760–3040, south fence y 1050–1078).
    expect(wps.some((w) => w.x >= 2780 && w.x <= 3020 && w.y >= 1020 && w.y <= 1100)).toBe(true);
    // At least two points out in the yard, and one near the maintenance shed front.
    expect(wps.filter((w) => w.y >= 1250 && w.x >= 2400 && w.x <= 3500).length).toBeGreaterThanOrEqual(2);
    expect(wps.some((w) => w.x >= 3250 && w.y >= 1400)).toBe(true);
    // And it can see the whole loop: spawn -> gap -> yard -> shed -> back.
    expect(map.anchors!.trex_lair).toEqual({ x: boss.x, y: boss.y });
  });

  it('ch2: T-Rex roams the courtyard and enters the grand lobby through the front doors', () => {
    const map = MAPS.ch2;
    const boss = map.spawns.find((s) => s.id === 'ch2-trex')!;
    const wps = boss.waypoints!;
    expect(wps.some((w) => w.x >= 2100 && w.x <= 2800 && w.y >= 1400 && w.y <= 1800), 'lobby waypoint').toBe(true);
    expect(wps.some((w) => w.y >= 2000), 'courtyard waypoint').toBe(true);
    expect(wps.some((w) => w.x >= 2260 && w.x <= 2620 && w.y >= 1930 && w.y <= 2060), 'front-door waypoint').toBe(true);
    // Front doors (gap x 2260–2620) are wide enough for the T-Rex (radius 78).
    for (const x of [2340, 2420, 2500]) expect(obstacleAt(map, x, 1926, 14)).toBeUndefined();
    expect(map.anchors!.trex_lair).toEqual({ x: boss.x, y: boss.y });
  });

  it('ch3: T-Rex ranges the arena and follows the dock road past the south opening', () => {
    const map = MAPS.ch3;
    const boss = map.spawns.find((s) => s.id === 'ch3-trex')!;
    const wps = boss.waypoints!;
    expect(wps.some((w) => w.x >= 2350 && w.x <= 3200 && w.y >= 1150 && w.y <= 1850), 'arena waypoint').toBe(true);
    expect(wps.some((w) => w.x >= 3100 && w.y >= 2040 && w.y <= 2170), 'dock-road waypoint').toBe(true);
    expect(wps.some((w) => w.x >= 3400 && w.y >= 1900 && w.y <= 2170), 'dock approach waypoint').toBe(true);
    expect(map.anchors!.trex_lair).toEqual({ x: boss.x, y: boss.y });
  });

  it('all six species appear across the three maps; herbivores are phased to daylight/dawn', () => {
    const all = REGION_IDS.flatMap((r) => MAPS[r].spawns);
    for (const sp of DINO_SPECIES) expect(all.some((s) => s.species === sp), `species ${sp}`).toBe(true);
    // ch1: brachiosaurus + gallimimus visible by day.
    const ch1 = MAPS.ch1.spawns;
    for (const sp of ['brachiosaurus', 'gallimimus'] as const) {
      const group = ch1.filter((s) => s.species === sp);
      expect(group.length, `ch1 ${sp}`).toBeGreaterThanOrEqual(2);
      expect(group.every((s) => s.phases?.includes('day'))).toBe(true);
    }
    // ch1 raptor pack (3+) at the SE nest, dilos (2+) at the stream.
    expect(ch1.filter((s) => s.species === 'raptor').length).toBeGreaterThanOrEqual(3);
    expect(ch1.filter((s) => s.species === 'dilophosaurus').length).toBeGreaterThanOrEqual(2);
    // ch2: kitchen raptor pack + lab dilos + night gallimimus in the courtyard.
    const ch2 = MAPS.ch2.spawns;
    expect(ch2.filter((s) => s.species === 'raptor').length).toBeGreaterThanOrEqual(3);
    expect(ch2.filter((s) => s.species === 'dilophosaurus').length).toBeGreaterThanOrEqual(2);
    expect(ch2.filter((s) => s.species === 'gallimimus' && s.phases?.includes('night')).length).toBeGreaterThanOrEqual(2);
    // ch3: arena raptor pack (4+) and herbivores on the grass slope at predawn/dawn.
    const ch3 = MAPS.ch3.spawns;
    expect(ch3.filter((s) => s.species === 'raptor').length).toBeGreaterThanOrEqual(4);
    for (const sp of ['brachiosaurus', 'triceratops'] as const) {
      const group = ch3.filter((s) => s.species === sp);
      expect(group.length, `ch3 ${sp}`).toBeGreaterThanOrEqual(2);
      expect(group.every((s) => s.phases?.includes('predawn') && s.phases?.includes('dawn'))).toBe(true);
    }
  });
});

/* ========================================================================== */
/*  9. anchors for art / events / engine                                      */
/* ========================================================================== */

describe('maps — anchors for events, art and engine', () => {
  for (const region of REGION_IDS) {
    const map = MAPS[region];

    it(`${region}: all required anchors exist and stay inside the map`, () => {
      const anchors = map.anchors ?? {};
      for (const key of REQUIRED_ANCHORS[region]) {
        expect(anchors[key], `${region} anchor ${key}`).toBeDefined();
        expect(Number.isFinite(anchors[key]!.x)).toBe(true);
        expect(Number.isFinite(anchors[key]!.y)).toBe(true);
        expect(anchors[key]!.x).toBeGreaterThanOrEqual(0);
        expect(anchors[key]!.y).toBeGreaterThanOrEqual(0);
        expect(anchors[key]!.x).toBeLessThanOrEqual(map.width);
        expect(anchors[key]!.y).toBeLessThanOrEqual(map.height);
      }
      expect(Object.keys(anchors).length).toBeGreaterThanOrEqual(50);
    });

    it(`${region}: event anchor set is covered (events live in content/events, not here)`, () => {
      const anchors = map.anchors ?? {};
      for (const key of EVENT_ANCHOR_EXPECTATIONS[region]) {
        expect(anchors[key], `${region} event anchor ${key}`).toBeDefined();
      }
      // Core event placements: fence faults, supply drops, power events.
      expect(anchors.fence).toBeDefined();
      expect(anchors.supply_zone).toBeDefined();
      expect(anchors.power).toBeDefined();
      // This module defines no dynamic events (6–8 per chapter are owned by content/events).
      expect((map as unknown as Record<string, unknown>).events).toBeUndefined();
      expect((map as unknown as Record<string, unknown>).dynamicEvents).toBeUndefined();
    });

    it(`${region}: node anchors (design names) coincide with node interactables`, () => {
      const chapter = CHAPTER_OF[region];
      for (const c of CHARACTER_IDS) {
        const id = nodeId(c, chapter);
        const it = map.interactables.find((i) => i.id === id)!;
        const anchorKey = `node-${c}:${chapter}`;
        expect(map.anchors![anchorKey], `${region} ${anchorKey}`).toEqual({ x: it.x, y: it.y });
      }
      if (region === 'ch1') {
        const grant = map.interactables.find((i) => i.id === 'node:grant:1')!;
        expect(map.anchors!['poi-tracks']).toEqual({ x: grant.x, y: grant.y });
      }
    });

    it(`${region}: key zone anchors are geometrically sensible`, () => {
      const a = map.anchors!;
      if (region === 'ch1') {
        // Paddock anchor inside the fenced interior; fence anchor on the south run; tunnel at the NE portal.
        expect(a.paddock!.x).toBeGreaterThan(1568);
        expect(a.paddock!.x).toBeLessThan(3112);
        expect(a.paddock!.y).toBeGreaterThan(248);
        expect(a.paddock!.y).toBeLessThan(1050);
        expect(a.fence!.y).toBeGreaterThanOrEqual(1040);
        expect(a.fence!.y).toBeLessThanOrEqual(1100);
        expect(a.tunnel!.x).toBeGreaterThan(4300);
        expect(a.tunnel!.y).toBeLessThan(800);
        expect(a.exit!.x).toBeGreaterThan(4300);
        expect(a.exit!.y).toBeLessThan(850);
        expect(a.ranger!.x).toBeGreaterThan(900);
        expect(a.ranger!.x).toBeLessThan(1400);
        expect(a.shed!.x).toBeGreaterThan(3500);
        expect(a.shed!.x).toBeLessThan(3840);
        // Stream anchor sits in the stream valley; raptor nest / dilo nest match nest coords.
        expect(a.stream!.y).toBeGreaterThan(2300);
        expect(Math.hypot(a.raptor_nest!.x - a['nest-raptor']!.x, a.raptor_nest!.y - a['nest-raptor']!.y)).toBeLessThan(30);
        expect(Math.hypot(a.dilo_nest!.x - a['nest-dilo']!.x, a.dilo_nest!.y - a['nest-dilo']!.y)).toBeLessThan(30);
      } else if (region === 'ch2') {
        // Lobby anchor inside the lobby; fence on the north perimeter; backlot north of the building;
        // service yard east; west yard west; exit at the garage apron.
        const lobbyRect = ROOMS_CH2.find((r) => r.key === 'lobby')!.rect;
        expect(a.lobby!.x).toBeGreaterThanOrEqual(lobbyRect[0]);
        expect(a.lobby!.x).toBeLessThanOrEqual(lobbyRect[0] + lobbyRect[2]);
        expect(a.lobby!.y).toBeGreaterThanOrEqual(lobbyRect[1]);
        expect(a.lobby!.y).toBeLessThanOrEqual(lobbyRect[1] + lobbyRect[3]);
        expect(a.fence!.y).toBeLessThan(320);
        expect(a.backlot!.y).toBeLessThan(640);
        expect(a.service_yard!.x).toBeGreaterThan(3480);
        expect(a.west_yard!.x).toBeLessThan(1360);
        expect(a.courtyard!.y).toBeGreaterThan(1960);
        expect(a.courtyard!.y).toBeLessThan(2600);
        expect(a.exit!.x).toBeGreaterThanOrEqual(3060);
        expect(a.exit!.x).toBeLessThanOrEqual(3380);
        expect(a.exit!.y).toBeGreaterThan(1940);
        expect(a.exit!.y).toBeLessThan(2060);
        expect(a.supply_zone!.y).toBeGreaterThan(1960);
      } else {
        // Arena anchor inside the electric-fenced field; lure near the lure station; boat on the pier;
        // sea east of the shoreline; shore on land; herbivore paddock in the grass slope.
        expect(a.arena!.x).toBeGreaterThan(2250);
        expect(a.arena!.x).toBeLessThan(3280);
        expect(a.arena!.y).toBeGreaterThan(1030);
        expect(a.arena!.y).toBeLessThan(1900);
        expect(Math.hypot(a.lure!.x - a['safehouse-lure']!.x, a.lure!.y - a['safehouse-lure']!.y)).toBeLessThan(160);
        expect(a.boat!.x).toBeGreaterThan(4500);
        expect(a.boat!.x).toBeLessThan(4680);
        expect(a.boat!.y).toBeGreaterThan(2080);
        expect(a.boat!.y).toBeLessThan(2240);
        expect(a.sea!.x).toBeGreaterThan(4600);
        expect(a.shore!.x).toBeLessThan(4500);
        expect(a.shore!.y).toBeGreaterThan(2350);
        expect(a.gate!.x).toBeGreaterThan(4050);
        expect(a.gate!.x).toBeLessThan(4200);
        expect(a.herbivore_paddock!.x).toBeGreaterThan(1200);
        expect(a.herbivore_paddock!.x).toBeLessThan(2100);
        expect(a.herbivore_paddock!.y).toBeGreaterThan(2180);
        expect(a.herbivore_paddock!.y).toBeLessThan(2580);
        expect(a['ahai-dock']).toBeDefined();
        expect(a['ahai-dock']!.x).toBeGreaterThan(3700);
        expect(a['ahai-dock']!.y).toBeGreaterThan(2020);
      }
    });
  }
});

/* ========================================================================== */
/*  10. determinism & data hygiene                                            */
/* ========================================================================== */

describe('maps — deterministic generation and data hygiene', () => {
  it('maps.ts contains no uncontrolled randomness or clock reads', () => {
    const source = readFileSync(new URL('./maps.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/\bMath\.random\b/);
    expect(source).not.toMatch(/\bDate\.now\b/);
    expect(source).not.toMatch(/new\s+Date\s*\(/);
    expect(source).toMatch(/mulberry32/);
    expect(source).toMatch(/mulberry32\(0x[0-9a-f]+\)/);
  });

  it('all maps survive a JSON round-trip (no NaN / Infinity / undefined holes)', () => {
    for (const region of REGION_IDS) {
      const map = MAPS[region];
      const round = JSON.parse(JSON.stringify(map)) as V2MapDef;
      expect(round).toEqual(map);
    }
  });

  it('all prop keys used anywhere are in the shared PROP_KEYS vocabulary', () => {
    for (const region of REGION_IDS) {
      for (const p of MAPS[region].props) {
        expect(PROP_KEYS as readonly string[]).toContain(p.key);
      }
    }
  });

  it('interactables/caches/safehouses/NPCs are not duplicated across regions', () => {
    const seen = new Map<string, string>();
    for (const region of REGION_IDS) {
      const map = MAPS[region];
      for (const id of [
        ...map.interactables.map((i) => i.id),
        ...map.caches.map((c) => c.id),
        ...map.safehouses.map((s) => s.id),
        ...map.npcs.map((n) => `npc:${n.id}`),
        ...map.spawns.map((s) => `spawn:${s.id}`),
      ]) {
        expect(seen.has(id), `${id} duplicated in ${region} and ${seen.get(id)}`).toBe(false);
        seen.set(id, region);
      }
    }
  });

  it('every archive/log/node/quest id from the canonical lists is placed in its own chapter map', () => {
    for (const region of REGION_IDS) {
      const chapter = CHAPTER_OF[region];
      const ids = new Set(MAPS[region].interactables.map((i) => i.id));
      for (const arc of ARCHIVE_IDS) expect(ids.has(`archive:${arc}`), `archive:${arc}`).toBe(arc.startsWith(`ch${chapter}-`));
      for (const log of LOG_IDS) expect(ids.has(log), log).toBe(log.startsWith(`log:ch${chapter}:`));
      for (const n of NODE_IDS) {
        const own = n.endsWith(`:${chapter}`);
        expect(ids.has(n), n).toBe(own);
      }
    }
  });
});
