/**
 * v2.0 world maps — three semi-open regions for 《侏罗纪公园：失控之夜》.
 *
 * Owned by levels (`maps.ts`, `maps.test.ts`, `docs/v2/MAPS.md`). Read-only for art/engine/QA.
 *
 * Conventions (must match docs/v2/MAPS.md):
 *  - World origin is top-left; +x is east, +y is south. Camera/renderer run y-down.
 *  - Building footprints are obstacle rects; facade props stand at the footprint's bottom-centre,
 *    facing south. Paths/clearings are carvable ground areas; forest blocks are non-walkable.
 *  - Player collision radius ≈ 22, interact radius 70–100, safehouse door radius 90.
 *  - All procedural scatter uses fixed seeds (mulberry32); nothing is random at import time.
 *  - Interactable ids follow src/v2/content/ids.ts; every requiredMapInteractables(chapter) id
 *    appears exactly once. Additional ids are `poi:*` markers only.
 */
import type { ChapterId, RegionId } from '../game/types';
import type { PropKey } from './props';
import type {
  InteractableKind,
  V2Cache,
  V2DinoSpawn,
  V2HideZone,
  V2Interactable,
  V2Light,
  V2MapDef,
  V2Nest,
  V2NpcPlacement,
  V2Obstacle,
  V2PropPlacement,
  V2Safehouse,
} from './types';

/* ------------------------------ tiny utilities ------------------------------ */

interface Rect { x: number; y: number; w: number; h: number }

/** Deterministic PRNG (mulberry32). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, list: readonly T[]): T {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))]!;
}

/** Axis-aligned bounding boxes covering a polyline corridor (used to keep scatter off paths/water). */
function pathRects(points: ReadonlyArray<readonly [number, number]>, half = 96): Rect[] {
  const out: Rect[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, y1] = points[i]!;
    const [x2, y2] = points[i + 1]!;
    out.push({
      x: Math.min(x1, x2) - half,
      y: Math.min(y1, y2) - half,
      w: Math.abs(x2 - x1) + half * 2,
      h: Math.abs(y2 - y1) + half * 2,
    });
  }
  return out;
}

/* --------------------------------- builder --------------------------------- */

type LightKind = NonNullable<V2Light['kind']>;

class Builder {
  props: V2PropPlacement[] = [];
  obstacles: V2Obstacle[] = [];
  hideZones: V2HideZone[] = [];
  lights: V2Light[] = [];
  interactables: V2Interactable[] = [];
  safehouses: V2Safehouse[] = [];
  npcs: V2NpcPlacement[] = [];
  caches: V2Cache[] = [];
  nests: V2Nest[] = [];
  spawns: V2DinoSpawn[] = [];
  anchors: Record<string, { x: number; y: number }> = {};
  readonly id: RegionId;
  readonly chapter: ChapterId;
  readonly title: string;
  readonly width: number;
  readonly height: number;

  constructor(id: RegionId, chapter: ChapterId, title: string, width: number, height: number) {
    this.id = id;
    this.chapter = chapter;
    this.title = title;
    this.width = width;
    this.height = height;
  }

  anchor(name: string, x: number, y: number): void {
    this.anchors[name] = { x, y };
  }

  prop(key: PropKey, x: number, y: number, extra: Partial<V2PropPlacement> = {}): void {
    this.props.push({ key, x, y, ...extra });
  }

  /** Solid obstacle: blocks movement + sight (buildings, walls, boulders, vehicles, forest). */
  solid(x: number, y: number, w: number, h: number, tag: string, sight = true): void {
    this.obstacles.push({ x, y, w, h, kind: 'solid', sight, tag });
  }

  /** Low cover: blocks movement only (sandbags, low crates, fallen logs). */
  low(x: number, y: number, w: number, h: number, tag: string): void {
    this.obstacles.push({ x, y, w, h, kind: 'low', sight: false, tag });
  }

  /** Destructible: T-Rex / raptors can smash through (wood barricades, crates, tents). */
  breakable(x: number, y: number, w: number, h: number, tag: string, sight = false): void {
    this.obstacles.push({ x, y, w, h, kind: 'destructible', sight, tag });
  }

  /** Electric fence segment (energised by chapter breaker/power; safe to walk beside, never across). */
  electric(x: number, y: number, w: number, h: number, tag = 'electric'): void {
    this.obstacles.push({ x, y, w, h, kind: 'fence', sight: false, tag });
  }

  hide(x: number, y: number, w: number, h: number, kind: 'grass' | 'shadow'): void {
    this.hideZones.push({ x, y, w, h, kind });
  }

  light(x: number, y: number, kind: LightKind, color: string, radius = 280, intensity = 0.9, flicker = 0.05): void {
    this.lights.push({ x, y, kind, color, radius, intensity, flicker });
  }

  /** Lamppost prop + warm pool of light at the lantern head. */
  lamp(x: number, y: number, color = '#ffb65c', radius = 280): void {
    this.prop('lamppost', x, y);
    this.light(x, y - 155, 'lamp', color, radius, 0.9, 0.07);
  }

  /** Floodlight prop + bright cone-ish pool. */
  flood(x: number, y: number, color = '#ffe3b8', radius = 360, kind: LightKind = 'facility'): void {
    this.prop('floodlight', x, y);
    this.light(x, y - 175, kind, color, radius, 1, 0.04);
  }

  /** Campfire prop + flickering fire light. */
  fire(x: number, y: number): void {
    this.prop('campfire', x, y);
    this.light(x, y - 24, 'fire', '#ff8a3c', 240, 0.95, 0.22);
  }

  /** Emergency wall/ceiling light prop + red or cold glow. */
  emergencyLight(x: number, y: number, color = '#ff5a3c', radius = 200): void {
    this.prop('vc_emergency_light', x, y);
    this.light(x, y - 55, 'emergency', color, radius, 0.9, 0.16);
  }

  interact(
    id: string,
    x: number,
    y: number,
    opts: { kind?: InteractableKind; label?: string; prompt?: string; radius?: number; anchor?: string | false } = {},
  ): void {
    const kind: InteractableKind =
      opts.kind ??
      (id.startsWith('main:')
        ? 'main'
        : id.startsWith('archive:')
          ? 'archive'
          : id.startsWith('log:')
            ? 'log'
            : id.startsWith('node:')
              ? 'node'
              : 'quest');
    const it: V2Interactable = { id, x, y, kind };
    if (opts.label) it.label = opts.label;
    if (opts.prompt) it.prompt = opts.prompt;
    if (opts.radius) it.radius = opts.radius;
    this.interactables.push(it);
    if (typeof opts.anchor === 'string') this.anchor(opts.anchor, x, y);
  }

  /** Marker-only point of interest (never blocks, never required; map discovery/route hint). */
  poi(id: string, label: string, x: number, y: number): void {
    this.interactables.push({ id, x, y, kind: 'poi', markerOnly: true, label });
    this.anchor(id, x, y);
  }

  /**
   * Cache + its visual container prop. Single-purpose caches (see docs/v2/MAPS.md):
   *  weapon  -> { weapon }              + weapon_case
   *  ammo    -> { ammo, ammoAmount }    + ammo_box
   *  material-> { material, materialAmount } + supply_crate
   *  supplies-> { items }               + medkit_box / supply_crate
   */
  cache(id: string, x: number, y: number, data: Omit<V2Cache, 'id' | 'x' | 'y'>, propKey?: PropKey): void {
    this.caches.push({ id, x, y, ...data });
    let key = propKey;
    if (!key) {
      if (data.kind === 'weapon') key = 'weapon_case';
      else if (data.kind === 'ammo') key = 'ammo_box';
      else if (data.kind === 'material') key = 'supply_crate';
      else {
        const keys = Object.keys(data.items ?? {});
        key = keys.length > 0 && keys.every((k) => k === 'medkit' || k === 'battery') ? 'medkit_box' : 'supply_crate';
      }
    }
    this.prop(key, x + 6, y + 16);
  }

  safehouse(id: string, name: string, x: number, y: number, doorX?: number, doorY?: number, radius = 90): void {
    const s: V2Safehouse = { id, name, x, y, radius };
    if (doorX !== undefined) s.doorX = doorX;
    if (doorY !== undefined) s.doorY = doorY;
    this.safehouses.push(s);
  }

  npc(id: V2NpcPlacement['id'], x: number, y: number, facing = 1.4): void {
    this.npcs.push({ id, x, y, facing });
  }

  nest(id: string, species: V2Nest['species'], x: number, y: number, radius: number, label: string): void {
    this.nests.push({ id, x, y, radius, species, label });
  }

  spawn(s: V2DinoSpawn): void {
    this.spawns.push(s);
  }
}

/* --------------------------- deterministic scatter -------------------------- */

type ScatterPool = 'forest' | 'edge' | 'meadow' | 'bank' | 'shore' | 'garden';

interface ScatterRegion extends Rect {
  count: number;
  pool: ScatterPool;
}

const SCATTER_POOLS: Record<ScatterPool, readonly PropKey[]> = {
  forest: ['tree_large', 'tree_large', 'tree_large', 'tree_canopy', 'palm', 'bamboo', 'dead_tree', 'fern', 'bush', 'grass_clump', 'vines', 'boulder', 'rock_cluster', 'fallen_log'],
  edge: ['tree_large', 'palm', 'bamboo', 'fern', 'bush', 'grass_clump', 'vines', 'rock_cluster'],
  meadow: ['grass_clump', 'grass_clump', 'grass_clump', 'fern', 'bush', 'tree_large', 'rock_cluster', 'boulder', 'fallen_log'],
  bank: ['fern', 'bush', 'grass_clump', 'mud_pool', 'fallen_log', 'boulder', 'palm', 'tree_large', 'dead_tree'],
  shore: ['driftwood', 'coast_rocks', 'grass_clump', 'rock_cluster', 'bush', 'driftwood'],
  garden: ['bush', 'fern', 'grass_clump', 'vc_plant', 'palm', 'tree_large', 'rock_cluster'],
};

function autoKeepouts(b: Builder, avoid: Rect[]): Rect[] {
  const keeps: Rect[] = [];
  for (const o of b.obstacles) keeps.push({ x: o.x - 30, y: o.y - 30, w: o.w + 60, h: o.h + 60 });
  for (const p of b.props) {
    if (p.key === 'tree_large' || p.key === 'tree_canopy' || p.key === 'palm' || p.key === 'bamboo') {
      keeps.push({ x: p.x - 26, y: p.y - 26, w: 52, h: 52 });
    } else if (p.key === 'explosive_barrel') {
      keeps.push({ x: p.x - 74, y: p.y - 74, w: 148, h: 148 });
    }
  }
  for (const it of b.interactables) keeps.push({ x: it.x - 58, y: it.y - 58, w: 116, h: 116 });
  for (const c of b.caches) keeps.push({ x: c.x - 52, y: c.y - 52, w: 104, h: 104 });
  for (const n of b.npcs) keeps.push({ x: n.x - 60, y: n.y - 60, w: 120, h: 120 });
  for (const s of b.safehouses) keeps.push({ x: s.x - 62, y: s.y - 62, w: 124, h: 124 });
  for (const n of b.nests) keeps.push({ x: n.x - 72, y: n.y - 72, w: 144, h: 144 });
  for (const sp of b.spawns) {
    keeps.push({ x: sp.x - 48, y: sp.y - 48, w: 96, h: 96 });
    for (const wp of sp.waypoints ?? []) keeps.push({ x: wp.x - 48, y: wp.y - 48, w: 96, h: 96 });
  }
  for (const p of Object.values(b.anchors)) keeps.push({ x: p.x - 44, y: p.y - 44, w: 88, h: 88 });
  keeps.push(...avoid);
  return keeps;
}

/**
 * Deterministic vegetation / debris scatter. Never places on paths, POIs, obstacles or water
 * (via auto keep-outs + explicit `avoid` rects), so routes and POIs stay visually readable.
 */
function scatter(b: Builder, seed: number, regions: ScatterRegion[], avoid: Rect[] = []): void {
  const rng = mulberry32(seed);
  const keeps = autoKeepouts(b, avoid);
  const placed: Array<{ x: number; y: number }> = [];
  for (const reg of regions) {
    let placedCount = 0;
    let tries = 0;
    while (placedCount < reg.count && tries < reg.count * 16) {
      tries++;
      const x = reg.x + rng() * reg.w;
      const y = reg.y + rng() * reg.h;
      if (x < 60 || y < 60 || x > b.width - 60 || y > b.height - 60) continue;
      if (keeps.some((k) => x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h)) continue;
      if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < 44)) continue;
      placed.push({ x, y });
      placedCount++;
      const key = pick(rng, SCATTER_POOLS[reg.pool]);
      switch (key) {
        case 'tree_canopy':
          b.prop('tree_canopy', x, y, { height: 430 + Math.round(rng() * 80), layer: 'foreground', alpha: 0.92, flip: rng() < 0.5 });
          break;
        case 'tree_large':
          if (reg.pool === 'forest' && rng() < 0.24) {
            b.prop('tree_canopy', x, y, { height: 440 + Math.round(rng() * 70), layer: 'foreground', alpha: 0.9, flip: rng() < 0.5 });
          } else {
            b.prop('tree_large', x, y, { height: 330 + Math.round(rng() * 80), flip: rng() < 0.5 });
          }
          break;
        case 'palm':
          b.prop('palm', x, y, { height: 290 + Math.round(rng() * 60), flip: rng() < 0.5 });
          break;
        case 'bamboo':
          b.prop('bamboo', x, y, { height: 270 + Math.round(rng() * 70), flip: rng() < 0.5 });
          break;
        case 'dead_tree':
          b.prop('dead_tree', x, y, { height: 290 + Math.round(rng() * 50), flip: rng() < 0.5 });
          break;
        case 'mud_pool':
          b.prop('mud_pool', x, y, { layer: 'ground', alpha: 0.88 });
          break;
        case 'vines':
          b.prop('vines', x, y, { height: 240 + Math.round(rng() * 60), layer: 'foreground', alpha: 0.8, flip: rng() < 0.5 });
          break;
        case 'boulder':
          b.prop('boulder', x, y, { height: 108 + Math.round(rng() * 42), flip: rng() < 0.5 });
          break;
        case 'rock_cluster':
          b.prop('rock_cluster', x, y, { height: 80 + Math.round(rng() * 36), flip: rng() < 0.5 });
          break;
        case 'fallen_log':
          b.prop('fallen_log', x, y, { height: 110 + Math.round(rng() * 40), flip: rng() < 0.5 });
          break;
        case 'coast_rocks':
          b.prop('coast_rocks', x, y, { height: 110 + Math.round(rng() * 40), flip: rng() < 0.5 });
          break;
        default:
          b.prop(key, x, y, { flip: rng() < 0.5 });
      }
    }
  }
}

/**
 * A non-walkable forest block: solid obstacle + deterministic tree/undergrowth props so the
 * block reads as dense jungle under the renderer and the ground painter can darken it.
 */
function forestBlock(
  b: Builder,
  rng: () => number,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { tag?: string; count?: number; under?: number; canopies?: number } = {},
): void {
  b.solid(x, y, w, h, opts.tag ?? 'forest');
  const n = opts.count ?? Math.max(1, Math.ceil((w * h) / 110000));
  const kinds: PropKey[] = ['tree_large', 'tree_large', 'tree_canopy', 'palm', 'bamboo', 'dead_tree'];
  for (let i = 0; i < n; i++) {
    const px = x + 34 + rng() * Math.max(24, w - 68);
    const py = y + 46 + rng() * Math.max(24, h - 70);
    const key = pick(rng, kinds);
    if (key === 'tree_canopy') {
      b.prop('tree_canopy', px, py, { height: 430 + Math.round(rng() * 80), layer: 'foreground', alpha: 0.92, flip: rng() < 0.5 });
    } else if (key === 'tree_large') {
      b.prop('tree_large', px, py, { height: 330 + Math.round(rng() * 80), flip: rng() < 0.5 });
    } else if (key === 'palm') {
      b.prop('palm', px, py, { height: 290 + Math.round(rng() * 60), flip: rng() < 0.5 });
    } else if (key === 'bamboo') {
      b.prop('bamboo', px, py, { height: 270 + Math.round(rng() * 70), flip: rng() < 0.5 });
    } else {
      b.prop('dead_tree', px, py, { height: 290 + Math.round(rng() * 50), flip: rng() < 0.5 });
    }
  }
  const u = opts.under ?? Math.max(1, Math.round((w * h) / 100000));
  for (let i = 0; i < u; i++) {
    const px = x + 24 + rng() * Math.max(20, w - 48);
    const py = y + 30 + rng() * Math.max(20, h - 60);
    const key: PropKey = rng() < 0.45 ? 'fern' : rng() < 0.62 ? 'bush' : 'vines';
    b.prop(key, px, py, key === 'vines' ? { height: 240 + Math.round(rng() * 60), layer: 'foreground', alpha: 0.82, flip: rng() < 0.5 } : { flip: rng() < 0.5 });
  }
  if (opts.canopies) {
    for (let i = 0; i < opts.canopies; i++) {
      const px = x + 20 + rng() * Math.max(20, w - 40);
      const py = y + 40 + rng() * Math.max(20, h - 60);
      b.prop('tree_canopy', px, py, { height: 440 + Math.round(rng() * 80), layer: 'foreground', alpha: 0.9, flip: rng() < 0.5 });
    }
  }
}

/** Fence run helper: obstacle segment + evenly spaced fence posts / electric-fence props. */
function fenceRun(
  b: Builder,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { kind?: 'electric' | 'solid' | 'wood'; postStep?: number; propStep?: number; tag?: string } = {},
): void {
  const kind = opts.kind ?? 'electric';
  if (kind === 'electric') b.electric(x, y, w, h, opts.tag ?? 'electric');
  else if (kind === 'wood') b.breakable(x, y, w, h, opts.tag ?? 'fence-wood', false);
  else b.solid(x, y, w, h, opts.tag ?? 'fence', false);
  const horizontal = w >= h;
  const len = horizontal ? w : h;
  const postStep = opts.postStep ?? 150;
  const propStep = opts.propStep ?? 190;
  const nPost = Math.max(1, Math.round(len / postStep));
  for (let i = 0; i < nPost; i++) {
    const t = (i + 0.5) / nPost;
    const px = horizontal ? x + t * w : x + w / 2;
    const py = horizontal ? y + h + 6 : y + t * h;
    b.prop('fence_post', px, py, { flip: i % 2 === 1 });
  }
  if (kind === 'electric') {
    const nProp = Math.max(1, Math.round(len / propStep));
    for (let i = 0; i < nProp; i++) {
      const t = (i + 0.5) / nProp;
      const px = horizontal ? x + t * w : x + w / 2;
      const py = horizontal ? y + h - 2 : y + t * h;
      b.prop('electric_fence', px, py, { height: 120, flip: i % 2 === 1 });
    }
  }
}

/** Constant palette for lights. */
const LIGHT = {
  WARM: '#ffb65c',
  SODIUM: '#ffb347',
  RED: '#ff5a3c',
  COOL: '#dfe9ff',
  FIRE: '#ff8a3c',
  DOCK: '#ffd27a',
  MOON: '#9fb6d8',
  GREEN: '#8fe3b0',
} as const;

/* ========================================================================== */
/*  CHAPTER 1 — 雨林与围栏区 (5000 × 2800)                                    */
/* ========================================================================== */

function buildCh1(): V2MapDef {
  const b = new Builder('ch1', 1, '雨林与围栏区', 5000, 2800);
  const rng = mulberry32(0x1a2b3c);

  const ENTRY = { x: 440, y: 2400 };
  b.anchor('start', ENTRY.x, ENTRY.y);
  b.anchor('entry', ENTRY.x, ENTRY.y);

  /* ---------------------------- landmarks / anchors ---------------------------- */
  b.anchor('jeep_wreck', 640, 2270);
  b.anchor('poi-tracks', 860, 2180);
  b.anchor('node-grant:1', 860, 2180);
  b.anchor('node-malcolm:1', 570, 2320);
  b.anchor('node-sattler:1', 950, 1840);
  b.anchor('node-muldoon:1', 2040, 1140);
  b.anchor('feeding', 900, 1810);
  b.anchor('ranger', 1150, 855);
  b.anchor('radio_tower', 1500, 700);
  b.anchor('fence', 2140, 1060);
  b.anchor('paddock', 2340, 640);
  b.anchor('paddock_gate', 2140, 1060);
  b.anchor('yard', 2700, 1380);
  b.anchor('trex_lair', 2860, 900);
  b.anchor('shed', 3670, 1315);
  b.anchor('maintenance', 3670, 1315);
  b.anchor('power', 3910, 1440);
  b.anchor('tunnel', 4490, 650);
  b.anchor('exit', 4490, 730);
  b.anchor('observation', 4170, 1990);
  b.anchor('raptor_nest', 4460, 2380);
  b.anchor('dilo_nest', 2420, 2340);
  b.anchor('stream', 2380, 2450);
  b.anchor('meadow', 1680, 2080);
  b.anchor('herbivore_clearing', 1680, 2080);
  b.anchor('patrol_cache', 4300, 2070);
  b.anchor('supply_zone', 1120, 2160);
  b.anchor('storm', 2140, 1060);

  /* ------------------------------- buildings & POIs ------------------------------- */

  // Ranger station: footprint (900,720,500,270), facade at bottom-centre (1150,990), porch y 990–1090.
  b.solid(900, 720, 500, 270, 'ranger-station');
  b.prop('ranger_station', 1150, 990, { height: 390 });
  b.prop('vc_radio_console', 1345, 1012, { height: 108 });
  b.prop('vc_desk', 965, 1012, { height: 104 });
  b.prop('vc_chair', 1040, 1024, { height: 78, flip: true });
  b.prop('medkit_box', 1246, 1108, { height: 56 });
  b.prop('supply_crate', 896, 1092, { height: 80 });
  b.prop('paddock_sign', 1440, 1210, { height: 132, flip: true });
  b.prop('trail_sign', 1160, 1140, { height: 94 });
  b.flood(946, 1108, '#ffe3b8', 300);
  b.lamp(1430, 1088, LIGHT.WARM, 280);

  // Radio tower on the ridge NE of the ranger station (lattice; small base obstacle).
  b.prop('radio_tower', 1500, 700, { height: 360 });
  b.solid(1470, 670, 60, 50, 'radio-tower');
  b.prop('generator', 1408, 760, { height: 128 });
  b.prop('fuel_drum', 1420, 806, { height: 104, flip: true });
  b.prop('supply_crate', 1588, 708, { height: 80 });

  // Parked ranger truck beside the station (keeps the approach to the west fence checkpoint).
  b.solid(1540, 980, 170, 90, 'truck');
  b.prop('truck', 1625, 1070, { height: 188, flip: true });

  // Feeding station compound (tents + truck + supplies). Xiaoman & Sattler node live here.
  b.breakable(740, 1720, 110, 80, 'tent', true);
  b.prop('tent', 795, 1800, { height: 164 });
  b.breakable(1020, 1640, 100, 70, 'tent', true);
  b.prop('tent', 1070, 1710, { height: 160, flip: true });
  b.solid(1120, 1810, 180, 95, 'truck');
  b.prop('truck', 1210, 1905, { height: 186, flip: true });
  b.breakable(1070, 1740, 70, 55, 'crate');
  b.prop('supply_crate', 1105, 1795, { height: 82 });
  b.prop('supply_crate', 750, 1742, { height: 76, flip: true });
  b.prop('fence_post', 1200, 1688, { flip: true });
  b.prop('fence_post', 1290, 1690);
  b.prop('paddock_sign', 1010, 1600, { height: 134 });
  b.prop('trail_sign', 940, 1888, { height: 92, flip: true });
  b.fire(940, 1690);
  b.flood(700, 1900, '#ffdfae', 320);
  b.hide(760, 1650, 130, 80, 'grass');
  b.hide(1210, 1740, 130, 80, 'grass');

  // Jeep wreck clearing (SW). Entry is just south-west of the wreck.
  b.solid(600, 2215, 150, 70, 'jeep-wreck');
  b.prop('jeep_wreck', 640, 2270, { height: 172, flip: true });
  b.prop('mud_pool', 560, 2350, { layer: 'ground', alpha: 0.9 });
  b.prop('mud_pool', 700, 2430, { layer: 'ground', alpha: 0.85 });
  b.prop('trail_sign', 490, 2310, { height: 94, flip: true });
  b.prop('palm', 430, 2260, { height: 310 });
  b.prop('tree_large', 350, 2350, { height: 370 });
  b.prop('fern', 520, 2240, { height: 92 });
  b.prop('grass_clump', 700, 2370, { height: 56 });
  b.prop('grass_clump', 540, 2450, { height: 54, flip: true });
  b.prop('boulder', 680, 2190, { height: 118, flip: true });
  b.prop('barricade', 360, 2330, { height: 88 });
  b.prop('sandbag', 560, 2280, { height: 68, flip: true });
  b.flood(520, 2460, '#ffe0b0', 280, 'vehicle');
  b.hide(660, 2390, 150, 90, 'shadow');
  b.hide(380, 2280, 140, 80, 'grass');

  // Paddock (T-Rex enclosure): x 1540–3140, y 220–1078. South gate closed; broken gap x 2760–3040.
  b.electric(1540, 220, 1600, 28); // north
  b.electric(1540, 248, 28, 802); // west
  b.electric(3112, 248, 28, 802); // east
  b.electric(1560, 1050, 480, 28); // south-west run
  b.electric(2040, 1050, 200, 28, 'paddock-gate'); // closed gate (obstacle; gate prop below)
  b.electric(2240, 1050, 520, 28); // south-mid run
  b.electric(3040, 1050, 100, 28); // south-east stub
  b.prop('paddock_gate', 2140, 1062, { height: 164 });
  b.prop('fence_broken', 2782, 1066, { height: 112, flip: true });
  b.prop('fence_broken', 3018, 1064, { height: 112 });
  b.prop('paddock_sign', 1902, 1128, { height: 136 });
  b.prop('breaker_box', 2310, 1110, { height: 108 });
  b.solid(2282, 1082, 56, 36, 'control-box');
  b.prop('lamppost', 2440, 1260, { height: 204 });
  b.light(2440, 1110, 'lamp', LIGHT.WARM, 270, 0.85, 0.07);
  // Fence props along the perimeter (posts + electric spans are generated by fenceRun-compatible props
  // below; the segments above carry the collision).
  for (let x = 1600; x <= 3080; x += 150) {
    if (x > 2000 && x < 2280) continue; // gate
    if (x > 2720 && x < 3080) continue; // broken gap
    b.prop('fence_post', x, 1084, { flip: Math.round(x / 150) % 2 === 0 });
  }
  for (let y = 300; y <= 1020; y += 150) {
    b.prop('fence_post', 1568, y + 8, { flip: Math.round(y / 150) % 2 === 0 });
    b.prop('fence_post', 3110, y + 8, { flip: Math.round(y / 150) % 2 === 1 });
  }
  for (let x = 1640; x <= 3040; x += 200) {
    if (x > 2020 && x < 2260) continue;
    if (x > 2740 && x < 3060) continue;
    b.prop('electric_fence', x, 1070, { height: 118, flip: Math.round(x / 200) % 2 === 1 });
  }
  for (let y = 330; y <= 1000; y += 200) {
    b.prop('electric_fence', 1562, y, { height: 118, flip: true });
    b.prop('electric_fence', 3118, y, { height: 118 });
  }
  // Paddock interior: mud wallow, cover, T-Rex lair.
  b.prop('mud_pool', 2200, 640, { layer: 'ground', alpha: 0.92 });
  b.prop('mud_pool', 2540, 960, { layer: 'ground', alpha: 0.86 });
  b.prop('bone_pile', 2620, 730, { height: 60, flip: true });
  b.prop('dead_tree', 1800, 820, { height: 320 });
  b.prop('tree_large', 1760, 430, { height: 360, flip: true });
  b.prop('palm', 2300, 360, { height: 300 });
  b.prop('fern', 2080, 760, { height: 94 });
  b.prop('bush', 2440, 560, { height: 108, flip: true });
  b.prop('grass_clump', 2160, 480, { height: 56 });
  b.prop('grass_clump', 2920, 720, { height: 58, flip: true });
  b.solid(1950, 600, 110, 70, 'boulder');
  b.prop('boulder', 2005, 670, { height: 128 });
  b.low(2500, 840, 120, 40, 'log');
  b.prop('fallen_log', 2560, 880, { height: 128, flip: true });
  b.solid(2700, 500, 90, 60, 'rock');
  b.prop('rock_cluster', 2745, 560, { height: 94, flip: true });
  b.solid(2000, 900, 80, 60, 'rock');
  b.prop('rock_cluster', 2040, 960, { height: 90 });
  b.hide(2380, 880, 150, 90, 'grass');
  b.hide(1780, 680, 150, 90, 'shadow');
  b.hide(2940, 600, 140, 90, 'grass');

  // Maintenance shed: footprint (3500,1200,340,230), facade (3670,1430), apron y 1430–1560.
  b.solid(3500, 1200, 340, 230, 'maintenance-shed');
  b.prop('maintenance_shed', 3670, 1430, { height: 350 });
  b.prop('breaker_box', 3866, 1372, { height: 112 });
  b.prop('generator', 3972, 1378, { height: 130 });
  b.solid(3940, 1330, 70, 50, 'generator');
  b.prop('fuel_drum', 3736, 1470, { height: 104 });
  b.prop('fuel_drum', 3772, 1480, { height: 100, flip: true });
  b.prop('supply_crate', 3524, 1462, { height: 82 });
  b.prop('floodlight', 3462, 1548, { height: 218 });
  b.light(3462, 1372, 'facility', '#ffe3b8', 380, 1, 0.04);
  b.lamp(3608, 1580, LIGHT.SODIUM, 270);
  b.prop('paddock_sign', 3880, 1560, { height: 132 });
  b.hide(3480, 1560, 140, 80, 'shadow');
  b.hide(3920, 1600, 140, 90, 'grass');

  // Access road from ranger → yard → shed; truck wreck as T-Rex cover in the yard.
  b.solid(2240, 1620, 170, 95, 'truck');
  b.prop('truck', 2325, 1715, { height: 186, flip: true });
  b.breakable(2060, 1380, 90, 40, 'barricade');
  b.prop('barricade', 2105, 1420, { height: 88 });
  b.breakable(2200, 1500, 90, 40, 'barricade');
  b.prop('barricade', 2245, 1540, { height: 86, flip: true });
  b.low(2500, 1580, 100, 40, 'sandbag');
  b.prop('sandbag', 2550, 1620, { height: 66 });
  b.low(1960, 1460, 100, 40, 'sandbag');
  b.prop('sandbag', 2010, 1500, { height: 64, flip: true });
  b.flood(2670, 1524, '#ffe0b0', 330);
  b.prop('fuel_drum', 2430, 1460, { height: 104, flip: true });
  b.prop('fuel_drum', 2464, 1476, { height: 100 });
  b.prop('bone_pile', 2960, 1660, { height: 58, flip: true });
  b.hide(2860, 1240, 160, 90, 'grass');
  b.hide(3140, 1720, 150, 90, 'shadow');
  b.hide(2380, 1340, 150, 86, 'grass');

  // Explosive barrels (non-blocking props; engine detonates them by prop key/index).
  b.prop('explosive_barrel', 2520, 1420, { height: 102 });
  b.prop('explosive_barrel', 3180, 1560, { height: 102, flip: true });
  b.prop('explosive_barrel', 3760, 1720, { height: 100 });

  // Old patrol camp / cache by the SE observation post.
  b.solid(4090, 1930, 160, 110, 'observation-post');
  b.prop('observation_post', 4170, 2040, { height: 300 });
  b.prop('campfire', 4180, 2200, { height: 76 });
  b.light(4180, 2176, 'fire', LIGHT.FIRE, 240, 0.95, 0.22);
  b.prop('tent', 3850, 1660, { height: 152, flip: true });
  b.prop('supply_crate', 4040, 2240, { height: 80, flip: true });
  b.prop('barricade', 4120, 2260, { height: 88 });
  b.prop('floodlight', 4040, 1880, { height: 214 });
  b.light(4040, 1704, 'facility', '#ffe0b0', 320, 0.95, 0.05);
  b.hide(4260, 2280, 140, 90, 'grass');
  b.hide(4380, 2240, 130, 80, 'shadow');
  b.hide(4300, 1930, 130, 80, 'grass');

  // Raptor nest (SE): nest prop, bones, cover.
  b.prop('nest_raptor', 4460, 2410, { height: 62 });
  b.prop('bone_pile', 4370, 2430, { height: 58, flip: true });
  b.prop('dead_tree', 4580, 2280, { height: 310, flip: true });
  b.prop('fallen_log', 4420, 2520, { height: 124 });
  b.prop('fern', 4520, 2420, { height: 92 });
  b.prop('bush', 4320, 2360, { height: 104, flip: true });
  b.prop('grass_clump', 4400, 2290, { height: 54 });
  b.hide(4330, 2430, 140, 80, 'grass');

  // Stream valley + dilo nest (south-central).
  b.prop('mud_pool', 1840, 2420, { layer: 'ground', alpha: 0.9 });
  b.prop('mud_pool', 2260, 2460, { layer: 'ground', alpha: 0.9 });
  b.prop('mud_pool', 2700, 2480, { layer: 'ground', alpha: 0.9 });
  b.prop('mud_pool', 3000, 2420, { layer: 'ground', alpha: 0.86 });
  b.prop('nest_dilo', 2420, 2356, { height: 66 });
  b.prop('bone_pile', 2490, 2320, { height: 56 });
  b.prop('dead_tree', 2640, 2540, { height: 310 });
  b.prop('fallen_log', 1990, 2520, { height: 122, flip: true });
  b.prop('fern', 2200, 2400, { height: 94 });
  b.prop('fern', 2560, 2480, { height: 92, flip: true });
  b.prop('bush', 2860, 2440, { height: 106 });
  b.low(2060, 2500, 110, 40, 'log');
  b.solid(2280, 2500, 90, 60, 'boulder');
  b.prop('boulder', 2325, 2560, { height: 124, flip: true });
  b.solid(2780, 2530, 100, 66, 'boulder');
  b.prop('boulder', 2830, 2596, { height: 126 });
  b.solid(2960, 2260, 100, 70, 'rock');
  b.prop('rock_cluster', 3010, 2330, { height: 94, flip: true });
  b.hide(2300, 2240, 140, 86, 'grass');
  b.hide(2620, 2260, 140, 86, 'grass');
  b.hide(1860, 2280, 130, 80, 'shadow');

  // Herbivore meadow (SW/S): open grass with a browse patch + scattered rocks.
  b.prop('nest_herbivore', 1540, 2280, { height: 78 });
  b.prop('grass_clump', 1600, 2160, { height: 56 });
  b.prop('grass_clump', 1780, 2040, { height: 54, flip: true });
  b.prop('grass_clump', 1500, 2040, { height: 56 });
  b.prop('fern', 1740, 2240, { height: 92 });
  b.prop('tree_large', 1470, 1960, { height: 350 });
  b.prop('palm', 1860, 1960, { height: 298, flip: true });
  b.solid(1420, 2180, 90, 60, 'rock');
  b.prop('rock_cluster', 1465, 2240, { height: 92 });
  b.solid(1880, 1900, 80, 50, 'rock');
  b.prop('rock_cluster', 1920, 1950, { height: 90, flip: true });
  b.solid(2000, 1950, 80, 50, 'rock');
  b.prop('rock_cluster', 2040, 2000, { height: 88 });
  b.hide(1600, 2120, 150, 90, 'grass');
  b.hide(1500, 2180, 140, 86, 'grass');

  // Tunnel portal (NE) + apron.
  b.solid(4400, 540, 180, 110, 'tunnel');
  b.prop('tunnel_entrance', 4490, 650, { height: 262 });
  b.prop('floodlight', 4370, 760, { height: 216 });
  b.light(4370, 584, 'facility', '#ffe0b0', 330, 1, 0.04);
  b.prop('supply_crate', 4400, 744, { height: 80 });
  b.breakable(4580, 820, 90, 40, 'barricade');
  b.prop('barricade', 4625, 860, { height: 86, flip: true });
  b.hide(4620, 900, 130, 80, 'shadow');

  /* ------------------------------- interactables ------------------------------- */

  // Main story (narrative order: ranger radio → paddock control → shed breaker → tunnel exit).
  b.interact('main:1:ranger-radio', 1340, 1045, { kind: 'main', label: '护林站电台', prompt: '使用电台与哈蒙德通话', radius: 95, anchor: 'main:1:ranger-radio' });
  b.interact('main:1:paddock', 2320, 1180, { kind: 'main', label: '围栏控制箱', prompt: '检查围栏区控制箱', radius: 95, anchor: 'main:1:paddock' });
  b.interact('main:1:breaker', 3910, 1440, { kind: 'main', label: '主电闸', prompt: '合上维护站主电闸', radius: 95, anchor: 'main:1:breaker' });
  b.interact('main:1:exit', 4490, 730, { kind: 'exit', label: '维修通道', prompt: '进入通往游客中心的维修通道', radius: 100, anchor: 'main:1:exit' });

  // Archives.
  b.interact('archive:ch1-1', 710, 2340, { kind: 'archive', label: '吉普残骸档案', prompt: '查看吉普残骸中的档案', anchor: 'archive:ch1-1' });
  b.interact('archive:ch1-2', 950, 1050, { kind: 'archive', label: '护林站档案', prompt: '查看护林站档案', anchor: 'archive:ch1-2' });
  b.interact('archive:ch1-3', 3590, 1505, { kind: 'archive', label: '维护站档案', prompt: '查看维护站档案', anchor: 'archive:ch1-3' });

  // Optional logs.
  b.interact('log:ch1:1', 4200, 2110, { kind: 'log', label: '观察哨日志', prompt: '阅读观察哨日志', anchor: 'log:ch1:1' });
  b.interact('log:ch1:2', 4380, 2330, { kind: 'log', label: '巢穴日志', prompt: '阅读巢穴旁的日志', anchor: 'log:ch1:2' });

  // Side-quest targets (all reachable before/independent of main progress).
  b.interact('sq:ch1-01:a', 1480, 830, { kind: 'quest', label: '西段围栏巡检点', prompt: '检查西段围栏', anchor: 'sq:ch1-01:a' });
  b.interact('sq:ch1-01:b', 3060, 1160, { kind: 'quest', label: '东段围栏巡检点', prompt: '检查东段围栏', anchor: 'sq:ch1-01:b' });
  b.interact('sq:ch1-02:med', 1250, 1075, { kind: 'quest', label: '护林站药柜', prompt: '取急救药品', anchor: 'sq:ch1-02:med' });
  b.interact('sq:ch1-02:kit', 760, 1860, { kind: 'quest', label: '小满的急救箱', prompt: '取小满的急救箱', anchor: 'sq:ch1-02:kit' });
  b.interact('sq:ch1-03:cache', 4300, 2070, { kind: 'quest', label: '巡逻员的遗物', prompt: '查看巡逻员遗留的储物箱', anchor: 'sq:ch1-03:cache' });
  b.interact('sq:ch1-03:radio', 1500, 780, { kind: 'quest', label: '无线电塔中继', prompt: '用无线电塔确认巡逻员信号', anchor: 'sq:ch1-03:radio' });

  // Personal nodes.
  b.interact('node:grant:1', 860, 2180, { kind: 'node', label: '风中的脚印', prompt: '追踪风中的脚印', anchor: 'node-grant:1' });
  b.interact('node:sattler:1', 950, 1840, { kind: 'node', label: '为小满处理伤口', prompt: '为小满处理伤口', anchor: 'node-sattler:1' });
  b.interact('node:malcolm:1', 570, 2320, { kind: 'node', label: '混沌记录仪', prompt: '取回吉普上的记录仪', anchor: 'node-malcolm:1' });
  b.interact('node:muldoon:1', 2040, 1140, { kind: 'node', label: '围栏门', prompt: '检查围栏门与电闸', anchor: 'node-muldoon:1' });

  // Marker-only POIs (map discovery; no interaction).
  b.poi('poi:ch1:meadow', '草甸', 1680, 2080);
  b.poi('poi:ch1:stream', '溪谷', 2300, 2410);
  b.poi('poi:ch1:paddock', '围栏区', 2340, 640);
  b.poi('poi:ch1:raptor-nest', '迅猛龙巢', 4520, 2290);
  b.poi('poi:ch1:radio-tower', '无线电塔', 1640, 700);
  b.poi('poi:ch1:tunnel', '维修通道', 4560, 800);
  b.poi('poi:ch1:jeep-wreck', '吉普残骸', 660, 2320);

  /* --------------------------------- safehouses --------------------------------- */

  const RANGER_DOOR = { x: 1170, y: 1045 };
  b.safehouse('ch1-ranger', '护林站', RANGER_DOOR.x, RANGER_DOOR.y, RANGER_DOOR.x, RANGER_DOOR.y, 90);
  b.anchor('safehouse-ranger', RANGER_DOOR.x, RANGER_DOOR.y);
  const SHED_DOOR = { x: 3670, y: 1495 };
  b.safehouse('ch1-shed', '维护站', SHED_DOOR.x, SHED_DOOR.y, SHED_DOOR.x, SHED_DOOR.y, 90);
  b.anchor('safehouse-shed', SHED_DOOR.x, SHED_DOOR.y);

  /* ----------------------------------- NPCs ----------------------------------- */

  b.npc('zhou', 1060, 1045, 1.5);
  b.npc('xiaoman', 880, 1810, 1.35);
  b.anchor('npc-zhou', 1060, 1045);
  b.anchor('npc-xiaoman', 880, 1810);

  /* ---------------------------------- caches ---------------------------------- */

  // Weapons — all six obtainable in ch1.
  b.cache('ch1-w-pistol', 810, 2310, { kind: 'weapon', weapon: 'pistol', label: '巡护员备用 9mm 手枪' });
  b.cache('ch1-w-shotgun', 1370, 1090, { kind: 'weapon', weapon: 'shotgun', label: '护林站霰弹枪' });
  b.cache('ch1-w-tranq', 960, 1740, { kind: 'weapon', weapon: 'tranq', label: '兽医麻醉枪' });
  b.cache('ch1-w-rifle', 3310, 1480, { kind: 'weapon', weapon: 'rifle', label: '维护站武器柜 · 狩猎步枪' });
  b.cache('ch1-w-stun', 3780, 1510, { kind: 'weapon', weapon: 'stun', label: '维护站电击器（工具武器）' });
  b.cache('ch1-w-flare', 4370, 2050, { kind: 'weapon', weapon: 'flare', label: '观察哨信号枪' });

  // Ammo.
  b.cache('ch1-a-pistol-jeep', 810, 2400, { kind: 'ammo', ammo: 'ammo_pistol', ammoAmount: 18, label: '9mm 手枪弹 ×18' });
  b.cache('ch1-a-pistol-ranger', 1300, 1180, { kind: 'ammo', ammo: 'ammo_pistol', ammoAmount: 18, label: '9mm 手枪弹 ×18' });
  b.cache('ch1-a-pistol-tunnel', 4210, 1030, { kind: 'ammo', ammo: 'ammo_pistol', ammoAmount: 18, label: '9mm 手枪弹 ×18' });
  b.cache('ch1-a-shotgun-ranger', 1450, 1110, { kind: 'ammo', ammo: 'ammo_shotgun', ammoAmount: 8, label: '霰弹 ×8' });
  b.cache('ch1-a-shotgun-shed', 3980, 1520, { kind: 'ammo', ammo: 'ammo_shotgun', ammoAmount: 8, label: '霰弹 ×8' });
  b.cache('ch1-a-rifle-gate', 2440, 1140, { kind: 'ammo', ammo: 'ammo_rifle', ammoAmount: 6, label: '步枪弹 ×6' });
  b.cache('ch1-a-rifle-shed', 3350, 1600, { kind: 'ammo', ammo: 'ammo_rifle', ammoAmount: 8, label: '步枪弹 ×8' });
  b.cache('ch1-a-tranq-feeding', 900, 1910, { kind: 'ammo', ammo: 'ammo_tranq', ammoAmount: 6, label: '麻醉镖 ×6' });
  b.cache('ch1-a-tranq-stream', 2540, 2260, { kind: 'ammo', ammo: 'ammo_tranq', ammoAmount: 6, label: '麻醉镖 ×6' });
  b.cache('ch1-a-flare-obs', 4290, 2210, { kind: 'ammo', ammo: 'ammo_flare', ammoAmount: 3, label: '信号弹 ×3' });
  b.cache('ch1-a-flare-tunnel', 4520, 900, { kind: 'ammo', ammo: 'ammo_flare', ammoAmount: 3, label: '信号弹 ×3' });

  // Materials (all five kinds; plenty near safehouses/side paths/nests).
  b.cache('ch1-m-electronics-radio', 1590, 800, { kind: 'material', material: 'electronics', materialAmount: 1, label: '电子元件' });
  b.cache('ch1-m-electronics-shed', 4060, 1390, { kind: 'material', material: 'electronics', materialAmount: 2, label: '电子元件 ×2' });
  b.cache('ch1-m-metal-jeep', 900, 2260, { kind: 'material', material: 'metal', materialAmount: 2, label: '金属零件 ×2' });
  b.cache('ch1-m-metal-ranger', 880, 1120, { kind: 'material', material: 'metal', materialAmount: 1, label: '金属零件' });
  b.cache('ch1-m-metal-shed', 3400, 1460, { kind: 'material', material: 'metal', materialAmount: 2, label: '金属零件 ×2' });
  b.cache('ch1-m-metal-paddock', 2200, 720, { kind: 'material', material: 'metal', materialAmount: 2, label: '金属零件 ×2' });
  b.cache('ch1-m-cloth-feeding', 1050, 1970, { kind: 'material', material: 'cloth', materialAmount: 1, label: '布料' });
  b.cache('ch1-m-cloth-stream', 2550, 2420, { kind: 'material', material: 'cloth', materialAmount: 1, label: '布料' });
  b.cache('ch1-m-chemicals-meadow', 1900, 2230, { kind: 'material', material: 'chemicals', materialAmount: 1, label: '化学品' });
  b.cache('ch1-m-chemicals-stream', 2440, 2500, { kind: 'material', material: 'chemicals', materialAmount: 2, label: '化学品 ×2' });
  b.cache('ch1-m-wood-gate', 2520, 1200, { kind: 'material', material: 'wood', materialAmount: 1, label: '木料' });
  b.cache('ch1-m-wood-shed', 3560, 1660, { kind: 'material', material: 'wood', materialAmount: 2, label: '木料 ×2' });

  // Supplies (medkits / batteries / decoy / trap / crafted parts).
  b.cache('ch1-s-medkit-feeding', 700, 1650, { kind: 'supplies', items: { medkit: 1 }, label: '医疗包' });
  b.cache('ch1-s-medkit-stream', 2260, 2280, { kind: 'supplies', items: { medkit: 1 }, label: '医疗包' });
  b.cache('ch1-s-medkit-obs', 4440, 2140, { kind: 'supplies', items: { medkit: 1 }, label: '医疗包' });
  b.cache('ch1-s-medkit-tunnel', 4460, 860, { kind: 'supplies', items: { medkit: 1 }, label: '医疗包' });
  b.cache('ch1-s-battery-ranger', 1480, 1180, { kind: 'supplies', items: { battery: 1 }, label: '电池' });
  b.cache('ch1-s-battery-shed', 3700, 1580, { kind: 'supplies', items: { battery: 1 }, label: '电池' });
  b.cache('ch1-s-decoy-jeep', 560, 2400, { kind: 'supplies', items: { decoy: 1 }, label: '诱饵' });
  b.cache('ch1-s-trap-yard', 3260, 1720, { kind: 'supplies', items: { trap: 1 }, label: '捕兽夹' });
  b.cache('ch1-s-partbarricade-shed', 4060, 1610, { kind: 'supplies', items: { part_barricade: 1 }, label: '路障部件' });
  b.cache('ch1-s-partlight-ranger', 1250, 1140, { kind: 'supplies', items: { part_light: 1 }, label: '照明部件' });

  /* ----------------------------------- nests ----------------------------------- */

  b.nest('nest:ch1:raptor', 'raptor', 4460, 2380, 180, '迅猛龙巢 · 东南观察哨');
  b.nest('nest:ch1:dilo', 'dilophosaurus', 2420, 2340, 170, '双脊龙巢 · 溪谷');
  b.anchor('nest-raptor', 4460, 2380);
  b.anchor('nest-dilo', 2420, 2340);

  /* ---------------------------------- spawns ----------------------------------- */

  // T-Rex boss (night): starts in the paddock, exits through the broken south gap (x 2760–3040),
  // then hunts across the yard toward the maintenance shed.
  b.spawn({
    id: 'ch1-trex', species: 'trex', x: 2860, y: 900, behavior: 'boss', radius: 820, phases: ['night'],
    waypoints: [
      { x: 2860, y: 900 }, { x: 2900, y: 1040 }, { x: 2900, y: 1220 }, { x: 2680, y: 1400 },
      { x: 3060, y: 1600 }, { x: 3400, y: 1660 }, { x: 3300, y: 1400 }, { x: 3000, y: 1220 },
      { x: 2900, y: 1040 },
    ],
  });
  // Raptor pack around the SE nest.
  b.spawn({
    id: 'ch1-raptor-1', species: 'raptor', x: 4340, y: 2300, behavior: 'patrol', radius: 230, group: 'ch1-raptors',
    waypoints: [{ x: 4340, y: 2300 }, { x: 4460, y: 2350 }, { x: 4520, y: 2320 }, { x: 4380, y: 2250 }],
  });
  b.spawn({
    id: 'ch1-raptor-2', species: 'raptor', x: 4480, y: 2360, behavior: 'patrol', radius: 200, group: 'ch1-raptors',
    waypoints: [{ x: 4480, y: 2360 }, { x: 4540, y: 2450 }, { x: 4420, y: 2470 }, { x: 4340, y: 2400 }],
  });
  b.spawn({
    id: 'ch1-raptor-3', species: 'raptor', x: 4480, y: 2200, behavior: 'hunt', radius: 260, group: 'ch1-raptors',
    waypoints: [{ x: 4480, y: 2200 }, { x: 4320, y: 2180 }, { x: 4400, y: 2280 }, { x: 4560, y: 2380 }],
  });
  // Dilos at the stream nest.
  b.spawn({
    id: 'ch1-dilo-1', species: 'dilophosaurus', x: 2360, y: 2310, behavior: 'patrol', radius: 190, group: 'ch1-dilos',
    waypoints: [{ x: 2360, y: 2310 }, { x: 2230, y: 2330 }, { x: 2400, y: 2400 }, { x: 2530, y: 2330 }],
  });
  b.spawn({
    id: 'ch1-dilo-2', species: 'dilophosaurus', x: 2540, y: 2390, behavior: 'hunt', radius: 220, group: 'ch1-dilos',
    waypoints: [{ x: 2540, y: 2390 }, { x: 2680, y: 2410 }, { x: 2560, y: 2250 }, { x: 2370, y: 2290 }],
  });
  // Daytime herbivores in the meadow / stream flats.
  b.spawn({ id: 'ch1-brach-1', species: 'brachiosaurus', x: 1560, y: 1990, behavior: 'ambient', radius: 220, group: 'ch1-herb', phases: ['day', 'dusk'], waypoints: [{ x: 1560, y: 1990 }, { x: 1700, y: 1980 }, { x: 1620, y: 2140 }] });
  b.spawn({ id: 'ch1-brach-2', species: 'brachiosaurus', x: 1770, y: 2160, behavior: 'ambient', radius: 200, group: 'ch1-herb', phases: ['day', 'dusk'], waypoints: [{ x: 1770, y: 2160 }, { x: 1640, y: 2220 }, { x: 1840, y: 2140 }] });
  b.spawn({ id: 'ch1-galli-1', species: 'gallimimus', x: 1730, y: 2060, behavior: 'ambient', radius: 300, group: 'ch1-galli', phases: ['day', 'dusk'], waypoints: [{ x: 1730, y: 2060 }, { x: 1880, y: 2040 }, { x: 1860, y: 2140 }, { x: 1660, y: 2140 }] });
  b.spawn({ id: 'ch1-galli-2', species: 'gallimimus', x: 1830, y: 2000, behavior: 'ambient', radius: 300, group: 'ch1-galli', phases: ['day', 'dusk'] });
  b.spawn({ id: 'ch1-galli-3', species: 'gallimimus', x: 1900, y: 2130, behavior: 'ambient', radius: 300, group: 'ch1-galli', phases: ['day', 'dusk'] });
  b.spawn({ id: 'ch1-galli-4', species: 'gallimimus', x: 1640, y: 2140, behavior: 'ambient', radius: 300, group: 'ch1-galli', phases: ['day', 'dusk'] });

  /* ------------------------------- hide zones (more) ------------------------------- */

  b.hide(1110, 2120, 150, 90, 'grass');
  b.hide(1740, 1560, 140, 86, 'shadow');
  b.hide(3300, 1780, 150, 90, 'grass');
  b.hide(1260, 1520, 140, 86, 'shadow');

  /* ----------------------------------- lights ---------------------------------- */
  // (lamp/flood/fire helpers already registered most; add station/yard ambience.)

  b.light(1150, 1010, 'facility', '#ffd9a0', 340, 0.85, 0.05);
  b.light(3670, 1440, 'facility', '#ffe0b0', 340, 0.9, 0.05);
  b.light(4490, 660, 'emergency', LIGHT.RED, 220, 0.8, 0.12);
  b.light(2320, 1130, 'emergency', LIGHT.RED, 180, 0.75, 0.16);
  b.light(1500, 690, 'emergency', LIGHT.RED, 160, 0.7, 0.2);

  /* --------------------------- forest border & interior blocks --------------------------- */

  // Dense non-walkable jungle framing the region (and inner patches between clearings).
  const forestBlocks: Array<[number, number, number, number]> = [
    // NW corner / north rim
    [80, 80, 300, 260], [380, 80, 260, 200], [640, 80, 250, 160], [890, 80, 300, 160], [1190, 80, 330, 170],
    [900, 260, 250, 300], [1150, 270, 240, 280],
    // north rim behind paddock
    [1540, 80, 300, 110], [1840, 80, 320, 110], [2160, 80, 320, 110], [2480, 80, 330, 110], [2810, 80, 330, 110],
    // NE corner around tunnel
    [3140, 80, 380, 130], [3520, 80, 360, 130], [3880, 80, 420, 160], [4300, 80, 300, 180], [4600, 80, 320, 260],
    [4660, 340, 260, 360], [4700, 700, 220, 400], [4740, 1100, 180, 340], [4720, 1440, 200, 300],
    [4700, 1740, 220, 300], [4680, 2060, 240, 600],
    // east / SE framing
    [4430, 1120, 200, 240], [4500, 1700, 180, 260], [3680, 2020, 180, 260], [3060, 1860, 220, 180],
    [3900, 2600, 700, 160], [3400, 2640, 480, 120],
    // south rim
    [80, 2640, 1150, 140], [1230, 2660, 1300, 120], [2530, 2660, 800, 120], [3330, 2640, 500, 140],
    // west rim + interior W patches
    [80, 380, 180, 500], [80, 880, 150, 520], [80, 1400, 150, 500], [80, 2300, 140, 360],
    [360, 1150, 220, 300], [470, 1470, 170, 160], [360, 1680, 220, 160],
  ];
  for (const [x, y, w, h] of forestBlocks) forestBlock(b, rng, x, y, w, h);

  // Extra boulders / logs in the wild (natural obstacles, away from main routes).
  const rocks: Array<[number, number, number, number]> = [
    [1380, 660, 90, 60], [760, 1340, 100, 66], [900, 1500, 90, 60], [700, 2080, 80, 50],
    [620, 2000, 100, 70], [1600, 1720, 100, 70], [1260, 2300, 100, 66], [1500, 2440, 100, 66],
    [1680, 2380, 100, 70], [2180, 1900, 100, 66], [2460, 2000, 100, 70], [2540, 1900, 90, 60],
    [3020, 1760, 90, 60], [3230, 1850, 90, 60], [3260, 1960, 100, 66], [3340, 2200, 100, 66],
    [3620, 2060, 90, 60], [3750, 2200, 100, 70], [3980, 2400, 110, 70], [4230, 1450, 100, 70],
    [4200, 1520, 80, 50], [4300, 1720, 90, 60], [3620, 2140, 90, 40], [1300, 1380, 90, 60],
    [1600, 1420, 100, 66], [1520, 1400, 70, 50], [1400, 1900, 90, 60], [2540, 2120, 90, 60],
    [3180, 2320, 90, 60], [3540, 2360, 100, 66], [4160, 2460, 100, 66], [4460, 1620, 100, 66],
    [520, 1300, 90, 60], [620, 1800, 100, 66], [840, 1320, 90, 60], [1230, 1880, 90, 60],
    [1860, 1340, 100, 66], [2360, 1900, 90, 60], [2880, 1960, 100, 66], [3180, 2120, 90, 60],
    [3700, 1420, 90, 60], [4380, 1880, 100, 66], [4620, 1600, 90, 60], [4660, 2320, 100, 66],
    [1320, 1480, 90, 60], [2140, 2080, 90, 60], [3480, 1900, 100, 66], [4560, 900, 90, 60],
  ];
  for (const [x, y, w, h] of rocks) {
    b.solid(x, y, w, h, 'rock');
    if (w >= 100) b.prop('boulder', x + w / 2, y + h + 10, { height: 116 + Math.round(rng() * 24), flip: rng() < 0.5 });
    else b.prop('rock_cluster', x + w / 2, y + h + 8, { height: 84 + Math.round(rng() * 18), flip: rng() < 0.5 });
  }
  // Wooden trail barriers / crates (destructible cover) away from routes.
  b.breakable(2870, 1740, 90, 40, 'barricade');
  b.prop('barricade', 2915, 1780, { height: 86, flip: true });
  b.breakable(1720, 1500, 90, 40, 'barricade');
  b.prop('barricade', 1765, 1540, { height: 86 });
  b.low(3560, 1960, 100, 40, 'sandbag');
  b.prop('sandbag', 3610, 2000, { height: 64, flip: true });

  /* ---------------------------------- scatter ---------------------------------- */

  const trailRects: Rect[] = [
    ...pathRects([[440, 2400], [660, 2280], [830, 2160], [900, 2040], [940, 1930], [900, 1840]], 104),
    ...pathRects([[980, 1760], [1020, 1600], [1090, 1400], [1140, 1220], [1170, 1100], [1170, 1045]], 104),
    ...pathRects([[1320, 1090], [1500, 1180], [1720, 1250], [1960, 1220], [2140, 1180], [2320, 1180], [2550, 1300], [2900, 1400], [3200, 1460], [3500, 1520]], 110),
    ...pathRects([[3760, 1540], [3960, 1420], [4180, 1220], [4340, 1000], [4420, 820], [4490, 730]], 108),
    ...pathRects([[3560, 1620], [3800, 1830], [3980, 2000], [4130, 2130], [4200, 2090], [4300, 2180], [4390, 2300], [4460, 2360]], 104),
    ...pathRects([[1100, 2000], [1400, 2060], [1680, 2120], [1960, 2240], [2200, 2300], [2400, 2330]], 104),
    ...pathRects([[1460, 1040], [1460, 900], [1480, 830]], 90),
  ];
  const avoid: Rect[] = [{ x: 1480, y: 2270, w: 1720, h: 330 }]; // stream / wet valley
  scatter(
    b,
    0x11c0ffee,
    [
      { x: 250, y: 760, w: 560, h: 860, count: 10, pool: 'forest' },
      { x: 240, y: 2000, w: 500, h: 520, count: 5, pool: 'forest' },
      { x: 3280, y: 300, w: 1180, h: 720, count: 9, pool: 'forest' },
      { x: 3960, y: 1120, w: 680, h: 860, count: 8, pool: 'forest' },
      { x: 3820, y: 2120, w: 760, h: 440, count: 6, pool: 'forest' },
      { x: 900, y: 2560, w: 2500, h: 140, count: 5, pool: 'forest' },
      { x: 1380, y: 1920, w: 820, h: 300, count: 8, pool: 'meadow' },
      { x: 1600, y: 2280, w: 1420, h: 260, count: 8, pool: 'bank' },
      { x: 1600, y: 1120, w: 1720, h: 400, count: 4, pool: 'meadow' },
      { x: 830, y: 1600, w: 360, h: 360, count: 3, pool: 'meadow' },
      { x: 3180, y: 1460, w: 500, h: 300, count: 3, pool: 'meadow' },
    ],
    [...trailRects, ...avoid],
  );

  return {
    id: b.id,
    chapter: b.chapter,
    title: b.title,
    width: b.width,
    height: b.height,
    entry: { x: ENTRY.x, y: ENTRY.y, facing: -0.75 },
    props: b.props,
    obstacles: b.obstacles,
    hideZones: b.hideZones,
    lights: b.lights,
    interactables: b.interactables,
    safehouses: b.safehouses,
    npcs: b.npcs,
    caches: b.caches,
    nests: b.nests,
    spawns: b.spawns,
    anchors: b.anchors,
    atmosphere: {
      baseRain: 0.42,
      baseFog: 0.26,
      groundTint: '#3a5a43',
      ambientWind: 0.5,
      music: 'day',
    },
  };
}

/* ========================================================================== */
/*  CHAPTER 2 — 游客中心 (4800 × 2700)                                        */
/* ========================================================================== */

/** Visitor-center wall run: obstacle + `vc_wall` overlay props along the wall. */
function vcWallRun(b: Builder, x: number, y: number, w: number, h: number): void {
  b.solid(x, y, w, h, 'vc-wall');
  if (w >= h) {
    const n = Math.max(1, Math.round(w / 320));
    for (let i = 0; i < n; i++) {
      const px = x + ((i + 0.5) * w) / n;
      b.prop('vc_wall', px, y + h + 2, { height: 238, flip: i % 2 === 1 });
    }
  } else {
    const n = Math.max(1, Math.round(h / 320));
    for (let i = 0; i < n; i++) {
      const py = y + ((i + 0.5) * h) / n;
      b.prop('vc_wall', x + w / 2, py + 22, { height: 238, flip: i % 2 === 1 });
    }
  }
}

function buildCh2(): V2MapDef {
  const b = new Builder('ch2', 2, '游客中心', 4800, 2700);
  const rng = mulberry32(0x2b3c4d);

  const ENTRY = { x: 2420, y: 2480 };
  b.anchor('start', ENTRY.x, ENTRY.y);
  b.anchor('entry', ENTRY.x, ENTRY.y);
  b.anchor('parking', 2400, 2520);
  b.anchor('courtyard', 2500, 2250);
  b.anchor('front_doors', 2440, 1940);
  b.anchor('lobby', 2440, 1620);
  b.anchor('corridor', 2450, 1160);
  b.anchor('kitchen', 1900, 860);
  b.anchor('pantry', 1560, 830);
  b.anchor('archive_room', 2480, 870);
  b.anchor('lab', 3050, 860);
  b.anchor('control', 3150, 1400);
  b.anchor('garage', 3400, 1680);
  b.anchor('security', 1700, 1750);
  b.anchor('medical', 1660, 1400);
  b.anchor('exit', 3250, 1990);
  b.anchor('power', 3340, 1450);
  b.anchor('supply_zone', 3100, 2380);
  b.anchor('fence', 2600, 264);
  b.anchor('backlot', 2400, 540);
  b.anchor('survey_camp', 1900, 500);
  b.anchor('radio_relay', 2860, 410);
  b.anchor('west_yard', 950, 1600);
  b.anchor('generator', 1095, 1325);
  b.anchor('service_yard', 4000, 1700);
  b.anchor('trex_lair', 3150, 2200);
  b.anchor('node-grant:2', 1550, 820);
  b.anchor('node-sattler:2', 1660, 1400);
  b.anchor('node-malcolm:2', 3180, 1480);
  b.anchor('node-muldoon:2', 1940, 1000);

  /* ============================ VISITOR CENTER SHELL ============================ */
  // Outer walls: x 1360–3480, y 640–1940, thickness 28.
  vcWallRun(b, 1360, 640, 2120, 28); // north
  vcWallRun(b, 1360, 640, 28, 1300); // west
  vcWallRun(b, 3452, 640, 28, 1300); // east
  vcWallRun(b, 1360, 1912, 900, 28); // south-west (to lobby front doors)
  vcWallRun(b, 2620, 1912, 440, 28); // south between front doors & garage door
  vcWallRun(b, 3380, 1912, 100, 28); // south-east stub

  // North row dividers: kitchen | archive | lab.
  vcWallRun(b, 2280, 640, 28, 420);
  vcWallRun(b, 2680, 640, 28, 420);
  // Corridor north wall (y 1060–1088): kitchen door 1840–2040, archive 2400–2580, lab 2920–3100.
  vcWallRun(b, 1360, 1060, 480, 28);
  vcWallRun(b, 2040, 1060, 360, 28);
  vcWallRun(b, 2580, 1060, 340, 28);
  vcWallRun(b, 3100, 1060, 380, 28);
  // Corridor south wall (y 1248–1276): medical door 1540–1720, lobby opening 2240–2540, control door 3040–3220.
  vcWallRun(b, 1360, 1248, 180, 28);
  vcWallRun(b, 1720, 1248, 520, 28);
  vcWallRun(b, 2540, 1248, 500, 28);
  vcWallRun(b, 3220, 1248, 260, 28);
  // West wing / lobby wall (x 1948–1976): security door gap y 1690–1870.
  vcWallRun(b, 1948, 1276, 28, 414);
  vcWallRun(b, 1948, 1870, 28, 42);
  // Medical / security divider.
  vcWallRun(b, 1388, 1570, 560, 28);
  // Lobby / east wing wall (x 2900–2928): lobby↔garage gap y 1700–1880.
  vcWallRun(b, 2900, 1276, 28, 424);
  vcWallRun(b, 2900, 1880, 28, 32);
  // Control / garage divider (y 1570–1598): gap x 3140–3320.
  vcWallRun(b, 2928, 1570, 212, 28);
  vcWallRun(b, 3320, 1570, 132, 28);

  // Door leaves (visual overlay; collision gaps are open — engine never locks them).
  b.prop('vc_door', 1940, 1084, { height: 196 });
  b.prop('vc_door', 2490, 1084, { height: 196, flip: true });
  b.prop('vc_door', 3010, 1084, { height: 196 });
  b.prop('vc_door', 1630, 1268, { height: 196, flip: true });
  b.prop('vc_door', 3130, 1268, { height: 196 });
  b.prop('vc_door', 1962, 1782, { height: 196 });
  b.prop('vc_door', 2914, 1792, { height: 196, flip: true });
  b.prop('vc_door', 3230, 1586, { height: 196, flip: true });
  b.prop('vc_door', 2330, 1930, { height: 202 });
  b.prop('vc_door', 2550, 1930, { height: 202, flip: true });
  b.prop('vc_door', 3220, 1930, { height: 212 });
  b.prop('vc_door_locked', 3456, 900, { height: 196 }); // decorative side door on the east facade
  b.prop('vc_pillar', 2226, 1272, { height: 300 });
  b.prop('vc_pillar', 2554, 1272, { height: 300, flip: true });

  /* ---------------------------------- lobby ---------------------------------- */

  b.solid(1990, 1410, 150, 60, 'reception-desk');
  b.prop('vc_desk', 2065, 1480, { height: 112 });
  b.prop('vc_chair', 2140, 1490, { height: 76, flip: true });
  b.solid(2540, 1355, 140, 55, 'skeleton');
  b.prop('vc_skeleton', 2610, 1420, { height: 300 });
  b.solid(2660, 1505, 120, 60, 'sofa');
  b.prop('vc_sofa', 2720, 1575, { height: 96, flip: true });
  b.prop('vc_sofa', 2800, 1740, { height: 94 });
  b.prop('vc_chair', 2650, 1700, { height: 74 });
  b.solid(2710, 1610, 100, 50, 'table');
  b.prop('vc_table', 2760, 1670, { height: 86, flip: true });
  // Atrium pillars.
  for (const [px, py, flip] of [[2040, 1340, false], [2840, 1340, true], [2040, 1840, false], [2720, 1840, true]] as Array<[number, number, boolean]>) {
    b.solid(px - 22, py - 22, 44, 44, 'pillar');
    b.prop('vc_pillar', px, py + 24, { height: 300, flip });
  }
  b.prop('vc_plant', 2140, 1376, { height: 146 });
  b.prop('vc_plant', 2836, 1768, { height: 142, flip: true });
  b.prop('vc_plant', 2110, 1904, { height: 138 });
  b.prop('vc_banner', 2430, 1306, { height: 190 });
  b.emergencyLight(2330, 1310, LIGHT.WARM, 220);
  b.emergencyLight(2700, 1310, LIGHT.RED, 200);
  b.light(2440, 1620, 'facility', '#ffd9a0', 420, 0.8, 0.04);
  b.hide(2000, 1510, 130, 70, 'shadow');
  b.hide(2620, 1740, 130, 70, 'shadow');

  /* --------------------------------- kitchen --------------------------------- */

  b.solid(1398, 700, 64, 200, 'pantry-shelf');
  b.prop('vc_pantry', 1432, 760, { height: 168 });
  b.prop('vc_pantry', 1432, 900, { height: 166, flip: true });
  b.solid(1720, 680, 300, 48, 'kitchen-counter');
  b.prop('vc_kitchen_counter', 1870, 740, { height: 110 });
  b.solid(2040, 880, 140, 60, 'kitchen-island');
  b.prop('vc_kitchen_island', 2110, 950, { height: 118 });
  b.solid(2140, 690, 110, 90, 'freezer');
  b.prop('vc_freezer', 2195, 790, { height: 178 });
  b.prop('vc_crate', 1780, 780, { height: 78 });
  b.prop('vc_crate', 1560, 1040, { height: 76, flip: true });
  b.emergencyLight(1900, 700, LIGHT.RED, 190);
  b.hide(1600, 880, 130, 80, 'shadow');
  b.hide(1860, 800, 130, 80, 'shadow');

  /* ------------------------------- archive room ------------------------------- */

  b.solid(2340, 690, 280, 50, 'bookshelf');
  b.prop('vc_pantry', 2480, 750, { height: 168 });
  b.prop('vc_pantry', 2620, 748, { height: 164, flip: true });
  b.solid(2520, 880, 110, 55, 'archive-desk');
  b.prop('vc_desk', 2575, 950, { height: 108 });
  b.prop('vc_chair', 2624, 960, { height: 74, flip: true });
  b.prop('vc_crate', 2372, 760, { height: 76 });
  b.emergencyLight(2480, 700, LIGHT.WARM, 180);
  b.hide(2380, 900, 100, 70, 'shadow');

  /* ----------------------------------- lab ----------------------------------- */

  b.solid(2760, 700, 200, 60, 'lab-bench');
  b.prop('vc_lab_bench', 2860, 770, { height: 110 });
  b.solid(3200, 690, 180, 60, 'lab-bench');
  b.prop('vc_lab_bench', 3290, 760, { height: 110, flip: true });
  b.solid(3370, 800, 80, 70, 'lab-tank');
  b.prop('vc_lab_tank', 3410, 880, { height: 168 });
  b.solid(3000, 680, 80, 50, 'lab-skeleton');
  b.prop('vc_skeleton', 3040, 740, { height: 290 });
  b.prop('vc_computer', 2950, 720, { height: 96 });
  b.prop('vc_crate', 2760, 1010, { height: 76, flip: true });
  b.emergencyLight(3100, 700, LIGHT.COOL, 200);
  b.emergencyLight(3380, 1000, LIGHT.RED, 180);
  b.hide(3040, 800, 130, 80, 'shadow');
  b.hide(2900, 900, 120, 76, 'shadow');

  /* --------------------------------- corridor --------------------------------- */
  // Two collapsed crates give cover without blocking the main corridor lane (row y≈1150).
  b.breakable(1440, 1206, 70, 40, 'crate');
  b.prop('vc_crate', 1475, 1246, { height: 78 });
  b.breakable(2760, 1206, 70, 40, 'crate');
  b.prop('vc_crate', 2795, 1246, { height: 76, flip: true });
  b.prop('vc_plant', 1720, 1120, { height: 140 });
  b.prop('vc_plant', 2890, 1120, { height: 144, flip: true });
  b.prop('vc_banner', 2100, 1120, { height: 184 });
  b.emergencyLight(1620, 1110, LIGHT.RED, 190);
  b.emergencyLight(2300, 1110, LIGHT.COOL, 200);
  b.emergencyLight(3000, 1110, LIGHT.RED, 190);
  b.hide(1780, 1128, 120, 60, 'shadow');
  b.hide(2860, 1128, 120, 60, 'shadow');

  /* --------------------------------- medical --------------------------------- */

  b.solid(1400, 1330, 110, 60, 'cot');
  b.prop('vc_sofa', 1455, 1390, { height: 92 });
  b.solid(1800, 1460, 90, 60, 'medical-table');
  b.prop('vc_table', 1845, 1520, { height: 88, flip: true });
  b.prop('vc_chair', 1580, 1410, { height: 74 });
  b.prop('medkit_box', 1680, 1500, { height: 56 });
  b.prop('vc_plant', 1912, 1320, { height: 136, flip: true });
  b.emergencyLight(1560, 1300, LIGHT.COOL, 210);
  b.hide(1600, 1360, 110, 70, 'shadow');

  /* --------------------------------- security -------------------------------- */

  b.solid(1440, 1660, 160, 60, 'security-desk');
  b.prop('vc_security_desk', 1520, 1720, { height: 114 });
  b.prop('vc_monitor_wall', 1500, 1626, { height: 208 });
  b.prop('vc_chair', 1600, 1736, { height: 74, flip: true });
  b.prop('vc_crate', 1720, 1650, { height: 76 });
  b.prop('vc_crate', 1830, 1680, { height: 74, flip: true });
  b.emergencyLight(1760, 1622, LIGHT.RED, 190);
  b.hide(1640, 1640, 120, 70, 'shadow');

  /* --------------------------------- control --------------------------------- */

  b.solid(2928, 1340, 90, 60, 'control-console');
  b.prop('vc_control_console', 2975, 1410, { height: 120 });
  b.solid(3380, 1340, 60, 80, 'breaker-panel');
  b.prop('vc_breaker_panel', 3410, 1430, { height: 140 });
  b.prop('vc_monitor_wall', 3300, 1316, { height: 206 });
  b.prop('vc_computer', 3020, 1318, { height: 96 });
  b.prop('vc_crate', 3260, 1530, { height: 74, flip: true });
  b.emergencyLight(3120, 1300, LIGHT.RED, 210);
  b.emergencyLight(3400, 1290, LIGHT.COOL, 160);
  b.hide(3220, 1380, 100, 70, 'shadow');

  /* ---------------------------------- garage --------------------------------- */

  b.solid(3130, 1700, 200, 110, 'truck');
  b.prop('truck', 3230, 1810, { height: 190, flip: true });
  b.prop('vc_crate', 2970, 1640, { height: 78 });
  b.prop('vc_crate', 3420, 1664, { height: 76, flip: true });
  b.prop('fuel_drum', 3420, 1860, { height: 104 });
  b.prop('fuel_drum', 3360, 1884, { height: 100, flip: true });
  b.prop('vc_fuse_box', 3000, 1662, { height: 118 });
  b.emergencyLight(3180, 1620, LIGHT.RED, 200);
  b.hide(2990, 1770, 110, 70, 'shadow');

  /* ================================ EXTERIOR: COURTYARD ================================ */

  // Rain puddles on the plaza / grounds (ground-layer props; wet storm-night look).
  b.prop('mud_pool', 2060, 2250, { layer: 'ground', alpha: 0.82 });
  b.prop('mud_pool', 2660, 2320, { layer: 'ground', alpha: 0.8 });
  b.prop('mud_pool', 940, 1830, { layer: 'ground', alpha: 0.78 });
  b.prop('mud_pool', 3520, 600, { layer: 'ground', alpha: 0.8 });

  // Entry drive / parking (south): keep the central lane x 2300–2560 clear.
  b.solid(1960, 2480, 190, 100, 'truck');
  b.prop('truck', 2055, 2580, { height: 190 });
  b.solid(2780, 2520, 110, 80, 'container');
  b.prop('container', 2835, 2600, { height: 188 });
  b.breakable(2260, 2560, 90, 40, 'barricade');
  b.prop('barricade', 2305, 2600, { height: 86 });
  b.breakable(2600, 2560, 90, 40, 'barricade');
  b.prop('barricade', 2645, 2600, { height: 86, flip: true });
  b.low(1880, 1980, 100, 40, 'sandbag');
  b.prop('sandbag', 1930, 2020, { height: 64 });
  b.prop('vc_banner', 2260, 2620, { height: 210 });
  b.prop('vc_banner', 2580, 2620, { height: 210, flip: true });
  b.prop('vc_plant', 2140, 2600, { height: 140 });
  b.prop('vc_plant', 2700, 2600, { height: 142, flip: true });
  b.lamp(2160, 2570, LIGHT.WARM, 280);
  b.lamp(2720, 2570, LIGHT.WARM, 280);

  // Courtyard plaza: planters, abandoned truck, container, sandbags, floodlights.
  b.low(2000, 2420, 110, 50, 'planter');
  b.prop('vc_plant', 2055, 2464, { height: 148 });
  b.low(2870, 2420, 110, 50, 'planter');
  b.prop('vc_plant', 2925, 2464, { height: 146, flip: true });
  b.low(2880, 2130, 110, 50, 'planter');
  b.prop('vc_plant', 2935, 2174, { height: 144 });
  b.solid(1910, 2030, 200, 110, 'truck');
  b.prop('truck', 2010, 2140, { height: 190 });
  b.solid(3180, 2360, 100, 70, 'container');
  b.prop('container', 3230, 2440, { height: 186, flip: true });
  b.low(2140, 1980, 100, 40, 'sandbag');
  b.prop('sandbag', 2190, 2020, { height: 64 });
  b.low(2700, 1980, 100, 40, 'sandbag');
  b.prop('sandbag', 2750, 2020, { height: 64, flip: true });
  b.lamp(1880, 2220, LIGHT.WARM, 290);
  b.lamp(3000, 2200, LIGHT.WARM, 290);
  b.lamp(2100, 2400, LIGHT.WARM, 280);
  b.lamp(2760, 2400, LIGHT.WARM, 280);
  b.flood(2200, 2020, '#ffe3b8', 340);
  b.flood(2660, 2020, '#ffe3b8', 340);
  b.hide(2160, 2110, 130, 80, 'grass');
  b.hide(3060, 2330, 120, 80, 'grass');
  b.hide(1840, 2460, 130, 80, 'grass');
  b.hide(3220, 2160, 130, 80, 'shadow');
  b.prop('mud_pool', 3180, 2400, { layer: 'ground', alpha: 0.8 });

  /* ================================ EXTERIOR: WEST YARD ================================ */

  b.solid(760, 1260, 280, 160, 'maintenance-shed');
  b.prop('maintenance_shed', 900, 1420, { height: 348 });
  b.solid(1060, 1300, 70, 50, 'generator');
  b.prop('generator', 1095, 1350, { height: 130 });
  b.prop('fuel_drum', 820, 1476, { height: 104 });
  b.prop('fuel_drum', 856, 1492, { height: 100, flip: true });
  b.prop('supply_crate', 782, 1490, { height: 82, flip: true });
  b.solid(600, 1800, 200, 110, 'truck');
  b.prop('truck', 700, 1910, { height: 188, flip: true });
  b.solid(1180, 1900, 100, 70, 'container');
  b.prop('container', 1230, 1970, { height: 188 });
  b.breakable(1320, 1480, 60, 46, 'crate');
  b.prop('vc_crate', 1350, 1526, { height: 78 });
  b.flood(1000, 1510, '#ffe3b8', 340);
  b.lamp(1150, 1680, LIGHT.WARM, 280);
  b.hide(880, 1620, 130, 80, 'shadow');
  b.hide(1160, 1800, 130, 80, 'grass');
  b.prop('trail_sign', 1480, 2200, { height: 94, flip: true });
  b.prop('explosive_barrel', 980, 1800, { height: 102 });

  /* ================================ EXTERIOR: BACKLOT ================================ */

  // North perimeter electric fence (y 250–278, x 900–4400) with a broken span at x 3600–3760.
  fenceRun(b, 900, 250, 2700, 28, { kind: 'electric', postStep: 280, propStep: 360 });
  b.prop('fence_broken', 3600, 280, { height: 112, flip: true });
  b.prop('fence_broken', 3760, 280, { height: 112 });
  fenceRun(b, 3760, 250, 640, 28, { kind: 'electric', postStep: 280, propStep: 360 });

  // Old survey camp in the backlot.
  b.breakable(1850, 400, 110, 80, 'tent', true);
  b.prop('tent', 1905, 480, { height: 162 });
  b.prop('campfire', 2000, 440, { height: 76 });
  b.light(2000, 416, 'fire', LIGHT.FIRE, 250, 0.95, 0.22);
  b.prop('supply_crate', 1806, 500, { height: 82, flip: true });
  b.prop('vc_crate', 2120, 560, { height: 76 });
  b.hide(2100, 560, 130, 70, 'grass');
  b.hide(2680, 580, 130, 70, 'grass');

  // Backlot radio relay mast.
  b.prop('radio_tower', 2860, 410, { height: 360 });
  b.solid(2830, 360, 60, 50, 'radio-relay');
  b.prop('generator', 2790, 460, { height: 126 });
  b.lamp(1500, 580, LIGHT.WARM, 260);

  /* ================================ EXTERIOR: SERVICE YARD ================================ */

  b.solid(4080, 1400, 110, 80, 'container');
  b.prop('container', 4135, 1480, { height: 190 });
  b.solid(4220, 1620, 110, 80, 'container');
  b.prop('container', 4275, 1700, { height: 186, flip: true });
  b.solid(4180, 1900, 110, 80, 'container');
  b.prop('container', 4235, 1980, { height: 188 });
  b.solid(4020, 1980, 190, 100, 'truck');
  b.prop('truck', 4115, 2080, { height: 190 });
  b.prop('fuel_drum', 3900, 1620, { height: 104 });
  b.prop('fuel_drum', 3936, 1640, { height: 100, flip: true });
  b.prop('supply_crate', 4020, 1520, { height: 82 });
  b.flood(3980, 1950, '#ffe3b8', 360);
  b.lamp(3950, 1460, LIGHT.WARM, 280);
  b.hide(4080, 1680, 120, 80, 'shadow');
  b.hide(4320, 1820, 120, 70, 'shadow');
  b.prop('explosive_barrel', 4060, 1580, { height: 102, flip: true });
  b.prop('trail_sign', 3760, 2120, { height: 94 });

  /* =============================== INTERACTABLES =============================== */

  // Main story (lobby → power → terminal → garage exit).
  b.interact('main:2:lobby', 2310, 1660, { kind: 'main', label: '进入大厅并找到林岚', prompt: '与林岚会合', radius: 95, anchor: 'main:2:lobby' });
  b.interact('main:2:power', 3340, 1450, { kind: 'main', label: '主配电盘', prompt: '恢复主电源', radius: 95, anchor: 'main:2:power' });
  b.interact('main:2:terminal', 2990, 1460, { kind: 'main', label: '主控终端', prompt: '操作主控终端', radius: 95, anchor: 'main:2:terminal' });
  b.interact('main:2:exit', 3250, 1990, { kind: 'exit', label: '车库出口', prompt: '从车库/维修通道离开', radius: 100, anchor: 'main:2:exit' });

  // Archives.
  b.interact('archive:ch2-1', 2060, 1570, { kind: 'archive', label: '大厅访客须知', prompt: '查看大厅访客须知', anchor: 'archive:ch2-1' });
  b.interact('archive:ch2-2', 3390, 980, { kind: 'archive', label: '实验室研究日志', prompt: '查看实验室研究日志', anchor: 'archive:ch2-2' });
  b.interact('archive:ch2-3', 3260, 1330, { kind: 'archive', label: '控制室安保记录', prompt: '查看控制室安保记录', anchor: 'archive:ch2-3' });

  // Optional logs.
  b.interact('log:ch2:1', 1640, 960, { kind: 'log', label: '厨房日志', prompt: '阅读厨房日志', anchor: 'log:ch2:1' });
  b.interact('log:ch2:2', 2400, 840, { kind: 'log', label: '档案室日志', prompt: '阅读档案室日志', anchor: 'log:ch2:2' });

  // Side-quest targets.
  b.interact('sq:ch2-01:relay-a', 3050, 1320, { kind: 'quest', label: '控制室继电器 A', prompt: '校准继电器 A', anchor: 'sq:ch2-01:relay-a' });
  b.interact('sq:ch2-01:relay-b', 1430, 1000, { kind: 'quest', label: '厨房继电器 B', prompt: '校准继电器 B', anchor: 'sq:ch2-01:relay-b' });
  b.interact('sq:ch2-01:relay-c', 2990, 1680, { kind: 'quest', label: '车库继电器 C', prompt: '校准继电器 C', anchor: 'sq:ch2-01:relay-c' });
  b.interact('sq:ch2-02:log-a', 2920, 840, { kind: 'quest', label: '研究日志 A · 实验柜', prompt: '取走研究日志 A', anchor: 'sq:ch2-02:log-a' });
  b.interact('sq:ch2-02:log-b', 3020, 880, { kind: 'quest', label: '研究日志 B', prompt: '取走研究日志 B', anchor: 'sq:ch2-02:log-b' });
  b.interact('sq:ch2-03:cooler', 2200, 840, { kind: 'quest', label: '冷藏样本箱', prompt: '取厨房冷藏样本', anchor: 'sq:ch2-03:cooler' });
  b.interact('sq:ch2-03:coolant', 3310, 860, { kind: 'quest', label: '冷却剂 · 实验台', prompt: '取实验台冷却剂', anchor: 'sq:ch2-03:coolant' });

  // Personal nodes.
  b.interact('node:grant:2', 1550, 820, { kind: 'node', label: '厨房储藏室', prompt: '查看厨房储藏室', anchor: 'node-grant:2' });
  b.interact('node:sattler:2', 1660, 1400, { kind: 'node', label: '医疗室伤员', prompt: '救治医疗室伤员', anchor: 'node-sattler:2' });
  b.interact('node:malcolm:2', 3180, 1480, { kind: 'node', label: '控制室真相', prompt: '调阅控制室真相', anchor: 'node-malcolm:2' });
  b.interact('node:muldoon:2', 1940, 1000, { kind: 'node', label: '厨房伏击点', prompt: '在厨房设伏', anchor: 'node-muldoon:2' });

  // Marker-only POIs.
  b.poi('poi:ch2:courtyard', '前广场', 2500, 2250);
  b.poi('poi:ch2:parking', '入口车道', 2400, 2540);
  b.poi('poi:ch2:backlot-camp', '旧勘察营地', 1760, 560);
  b.poi('poi:ch2:radio-relay', '后场中继塔', 2770, 430);
  b.poi('poi:ch2:west-yard', '西侧动力院', 960, 1650);
  b.poi('poi:ch2:service-yard', '东侧后勤院', 3960, 1760);

  /* ================================ SAFEHouses / NPCs ================================ */

  b.safehouse('ch2-lobby', '大厅临时安全屋', 2600, 1720, 2600, 1760, 90);
  b.anchor('safehouse-lobby', 2600, 1760);
  b.safehouse('ch2-security', '保安室', 1700, 1760, 1962, 1780, 90);
  b.anchor('safehouse-security', 1962, 1780);

  b.npc('linlan', 2210, 1660, 0.35);
  b.anchor('npc-linlan', 2210, 1660);
  b.anchor('linlan', 2210, 1660);

  /* ================================== CACHES ================================== */

  // Weapons — all six obtainable in ch2.
  b.cache('ch2-w-pistol', 1840, 1860, { kind: 'weapon', weapon: 'pistol', label: '保安室备用 9mm 手枪' });
  b.cache('ch2-w-shotgun', 1860, 1690, { kind: 'weapon', weapon: 'shotgun', label: '保安室霰弹枪' });
  b.cache('ch2-w-stun', 1480, 1840, { kind: 'weapon', weapon: 'stun', label: '保安室电击器（工具武器）' });
  b.cache('ch2-w-tranq', 3240, 900, { kind: 'weapon', weapon: 'tranq', label: '实验室麻醉枪' });
  b.cache('ch2-w-rifle', 890, 1480, { kind: 'weapon', weapon: 'rifle', label: '维护小屋武器箱 · 狩猎步枪' });
  b.cache('ch2-w-flare', 3390, 1650, { kind: 'weapon', weapon: 'flare', label: '车库信号枪' });

  // Ammo.
  b.cache('ch2-a-pistol-security', 1660, 1860, { kind: 'ammo', ammo: 'ammo_pistol', ammoAmount: 18, label: '9mm 手枪弹 ×18' });
  b.cache('ch2-a-pistol-lobby', 2110, 1860, { kind: 'ammo', ammo: 'ammo_pistol', ammoAmount: 12, label: '9mm 手枪弹 ×12' });
  b.cache('ch2-a-pistol-courtyard', 1880, 2420, { kind: 'ammo', ammo: 'ammo_pistol', ammoAmount: 12, label: '9mm 手枪弹 ×12' });
  b.cache('ch2-a-shotgun-security', 1900, 1800, { kind: 'ammo', ammo: 'ammo_shotgun', ammoAmount: 8, label: '霰弹 ×8' });
  b.cache('ch2-a-shotgun-backlot', 1770, 500, { kind: 'ammo', ammo: 'ammo_shotgun', ammoAmount: 6, label: '霰弹 ×6' });
  b.cache('ch2-a-rifle-control', 3220, 1400, { kind: 'ammo', ammo: 'ammo_rifle', ammoAmount: 6, label: '步枪弹 ×6' });
  b.cache('ch2-a-rifle-west', 860, 1540, { kind: 'ammo', ammo: 'ammo_rifle', ammoAmount: 8, label: '步枪弹 ×8' });
  b.cache('ch2-a-rifle-service', 4140, 1560, { kind: 'ammo', ammo: 'ammo_rifle', ammoAmount: 8, label: '步枪弹 ×8' });
  b.cache('ch2-a-tranq-lab', 3300, 980, { kind: 'ammo', ammo: 'ammo_tranq', ammoAmount: 6, label: '麻醉镖 ×6' });
  b.cache('ch2-a-tranq-service', 3890, 1420, { kind: 'ammo', ammo: 'ammo_tranq', ammoAmount: 6, label: '麻醉镖 ×6' });
  b.cache('ch2-a-flare-garage', 2990, 1850, { kind: 'ammo', ammo: 'ammo_flare', ammoAmount: 3, label: '信号弹 ×3' });
  b.cache('ch2-a-flare-service', 4350, 1880, { kind: 'ammo', ammo: 'ammo_flare', ammoAmount: 3, label: '信号弹 ×3' });

  // Materials.
  b.cache('ch2-m-electronics-archive', 2580, 820, { kind: 'material', material: 'electronics', materialAmount: 2, label: '电子元件 ×2' });
  b.cache('ch2-m-electronics-control', 3400, 1500, { kind: 'material', material: 'electronics', materialAmount: 1, label: '电子元件' });
  b.cache('ch2-m-electronics-backlot', 2940, 500, { kind: 'material', material: 'electronics', materialAmount: 2, label: '电子元件 ×2' });
  b.cache('ch2-m-metal-west', 1180, 1400, { kind: 'material', material: 'metal', materialAmount: 2, label: '金属零件 ×2' });
  b.cache('ch2-m-metal-garage', 3390, 1880, { kind: 'material', material: 'metal', materialAmount: 2, label: '金属零件 ×2' });
  b.cache('ch2-m-metal-service', 4110, 1820, { kind: 'material', material: 'metal', materialAmount: 2, label: '金属零件 ×2' });
  b.cache('ch2-m-cloth-lobby', 2860, 1500, { kind: 'material', material: 'cloth', materialAmount: 1, label: '布料' });
  b.cache('ch2-m-cloth-medical', 1600, 1520, { kind: 'material', material: 'cloth', materialAmount: 2, label: '布料 ×2' });
  b.cache('ch2-m-chemicals-backlot', 2140, 500, { kind: 'material', material: 'chemicals', materialAmount: 2, label: '化学品 ×2' });
  b.cache('ch2-m-chemicals-west', 1240, 1620, { kind: 'material', material: 'chemicals', materialAmount: 1, label: '化学品' });
  b.cache('ch2-m-wood-west', 700, 1560, { kind: 'material', material: 'wood', materialAmount: 2, label: '木料 ×2' });
  b.cache('ch2-m-wood-service', 3840, 1580, { kind: 'material', material: 'wood', materialAmount: 2, label: '木料 ×2' });

  // Supplies.
  b.cache('ch2-s-medkit-security', 1580, 1840, { kind: 'supplies', items: { medkit: 1 }, label: '医疗包' });
  b.cache('ch2-s-medkit-medical', 1480, 1500, { kind: 'supplies', items: { medkit: 1 }, label: '医疗包' });
  b.cache('ch2-s-medkit-lobby', 2510, 1810, { kind: 'supplies', items: { medkit: 1 }, label: '医疗包' });
  b.cache('ch2-s-medkit-backlot', 2040, 520, { kind: 'supplies', items: { medkit: 1 }, label: '医疗包' });
  b.cache('ch2-s-battery-lobby', 2200, 1850, { kind: 'supplies', items: { battery: 1 }, label: '电池' });
  b.cache('ch2-s-battery-control', 3100, 1510, { kind: 'supplies', items: { battery: 1 }, label: '电池' });
  b.cache('ch2-s-battery-west', 760, 1600, { kind: 'supplies', items: { battery: 1 }, label: '电池' });
  b.cache('ch2-s-decoy-archive', 2440, 1020, { kind: 'supplies', items: { decoy: 1 }, label: '诱饵' });
  b.cache('ch2-s-trap-garage', 3040, 1650, { kind: 'supplies', items: { trap: 1 }, label: '捕兽夹' });
  b.cache('ch2-s-trap-service', 4260, 1800, { kind: 'supplies', items: { trap: 1 }, label: '捕兽夹' });
  b.cache('ch2-s-partbarricade-service', 3990, 1340, { kind: 'supplies', items: { part_barricade: 1 }, label: '路障部件' });
  b.cache('ch2-s-partlight-service', 3900, 1720, { kind: 'supplies', items: { part_light: 1 }, label: '照明部件' });

  /* ================================== NESTS ================================== */

  b.nest('nest:ch2:raptor', 'raptor', 2080, 820, 150, '迅猛龙巢 · 厨房');
  b.nest('nest:ch2:dilo', 'dilophosaurus', 2820, 900, 150, '双脊龙巢 · 实验室');
  b.anchor('nest-raptor', 2080, 820);
  b.anchor('nest-dilo', 2820, 900);
  b.prop('nest_raptor', 2080, 840, { height: 62 });
  b.prop('nest_dilo', 2820, 914, { height: 66 });

  /* ================================== SPAWNS ================================== */

  // T-Rex boss (night): roams the courtyard and the grand lobby through the front doors.
  b.spawn({
    id: 'ch2-trex', species: 'trex', x: 3150, y: 2200, behavior: 'boss', radius: 1200, phases: ['night'],
    waypoints: [
      { x: 3150, y: 2200 }, { x: 2700, y: 2280 }, { x: 2450, y: 2350 }, { x: 2430, y: 2120 },
      { x: 2420, y: 1960 }, { x: 2420, y: 1770 }, { x: 2400, y: 1560 }, { x: 2400, y: 1400 },
      { x: 2420, y: 1620 }, { x: 2420, y: 1800 }, { x: 2430, y: 1950 }, { x: 2430, y: 2070 },
      { x: 2230, y: 2140 }, { x: 1960, y: 2280 }, { x: 2250, y: 2360 }, { x: 2560, y: 2430 },
      { x: 2900, y: 2300 }, { x: 3150, y: 2260 },
    ],
  });
  // Kitchen raptor pack (always active): two hold the kitchen, one hunts the corridor edge.
  b.spawn({
    id: 'ch2-raptor-1', species: 'raptor', x: 1840, y: 840, behavior: 'patrol', radius: 150, group: 'ch2-raptors',
    waypoints: [{ x: 1840, y: 840 }, { x: 1730, y: 900 }, { x: 1840, y: 960 }, { x: 1950, y: 840 }],
  });
  b.spawn({
    id: 'ch2-raptor-2', species: 'raptor', x: 1700, y: 920, behavior: 'patrol', radius: 150, group: 'ch2-raptors',
    waypoints: [{ x: 1700, y: 920 }, { x: 1600, y: 1000 }, { x: 1750, y: 1000 }, { x: 1620, y: 800 }],
  });
  b.spawn({
    id: 'ch2-raptor-3', species: 'raptor', x: 2120, y: 980, behavior: 'hunt', radius: 230, group: 'ch2-raptors',
    waypoints: [{ x: 2120, y: 980 }, { x: 1950, y: 1000 }, { x: 1950, y: 1150 }, { x: 2450, y: 1150 }, { x: 2450, y: 1340 }],
  });
  // Lab dilos.
  b.spawn({
    id: 'ch2-dilo-1', species: 'dilophosaurus', x: 2790, y: 880, behavior: 'patrol', radius: 150, group: 'ch2-dilos',
    waypoints: [{ x: 2790, y: 880 }, { x: 2900, y: 950 }, { x: 2850, y: 1000 }, { x: 2950, y: 900 }],
  });
  b.spawn({
    id: 'ch2-dilo-2', species: 'dilophosaurus', x: 3220, y: 980, behavior: 'hunt', radius: 180, group: 'ch2-dilos',
    waypoints: [{ x: 3220, y: 980 }, { x: 3100, y: 950 }, { x: 3200, y: 880 }, { x: 3300, y: 950 }],
  });
  // Gallimimus in the courtyard (night; skittish ambient flavour).
  b.spawn({
    id: 'ch2-galli-1', species: 'gallimimus', x: 2900, y: 2320, behavior: 'ambient', radius: 280, group: 'ch2-galli', phases: ['night'],
    waypoints: [{ x: 2900, y: 2320 }, { x: 2700, y: 2420 }, { x: 3220, y: 2300 }, { x: 2100, y: 2300 }, { x: 1880, y: 2380 }],
  });
  b.spawn({ id: 'ch2-galli-2', species: 'gallimimus', x: 2080, y: 2300, behavior: 'ambient', radius: 280, group: 'ch2-galli', phases: ['night'] });
  b.spawn({ id: 'ch2-galli-3', species: 'gallimimus', x: 1880, y: 2380, behavior: 'ambient', radius: 280, group: 'ch2-galli', phases: ['night'] });
  b.spawn({ id: 'ch2-galli-4', species: 'gallimimus', x: 3220, y: 2300, behavior: 'ambient', radius: 280, group: 'ch2-galli', phases: ['night'] });

  /* ============================ FOREST + ROCKS + SCATTER ============================ */

  const forestBlocks: Array<[number, number, number, number]> = [
    // west rim
    [80, 80, 260, 500], [80, 620, 190, 560], [80, 1220, 180, 520], [80, 1800, 210, 540], [80, 2380, 160, 240],
    // north rim (above perimeter fence)
    [360, 80, 380, 150], [780, 80, 520, 140], [1340, 80, 700, 140], [2080, 80, 760, 140], [2880, 80, 700, 140],
    [3620, 80, 420, 150], [4080, 80, 360, 140],
    // north backlot between fence and trail (y 320–440; trail runs y≈550)
    [1100, 320, 500, 120], [2000, 320, 600, 120], [3000, 320, 500, 120], [3900, 320, 300, 140],
    // NE / east rim
    [4480, 200, 320, 480], [4610, 720, 190, 560], [4590, 1320, 210, 420], [4580, 1780, 220, 520], [4540, 2320, 260, 240],
    // south rim
    [80, 2620, 900, 80], [1040, 2620, 1100, 80], [2200, 2620, 900, 80], [3160, 2620, 900, 80], [4120, 2620, 680, 80],
    // interior patches (west garden, SW, east service, south lawn)
    [360, 900, 220, 260], [360, 1420, 240, 300], [380, 2020, 220, 260], [480, 1180, 160, 200],
    [1380, 2340, 260, 240], [500, 2360, 360, 240], [4160, 660, 260, 260],
    [4140, 2400, 300, 220], [3540, 2460, 320, 160],
  ];
  for (const [x, y, w, h] of forestBlocks) forestBlock(b, rng, x, y, w, h);

  // Natural rock/log obstacles around the grounds (off paths; boss routes kept clear).
  const rocks: Array<[number, number, number, number]> = [
    [1380, 760, 90, 60], [1300, 1020, 90, 60], [640, 1140, 100, 66], [560, 1560, 100, 66],
    [460, 1960, 100, 66], [900, 1980, 100, 66], [1440, 1880, 100, 66], [1500, 2320, 100, 66],
    [1700, 2480, 100, 66], [3020, 2500, 100, 66], [3340, 2420, 90, 60], [3450, 2100, 90, 60],
    [3680, 1780, 100, 66], [3650, 1520, 90, 60], [3780, 1320, 90, 60], [4100, 1180, 100, 66],
    [4300, 1280, 100, 66], [4260, 1440, 90, 60], [4400, 2100, 100, 66], [4360, 2280, 100, 66],
    [3720, 2380, 100, 66], [3620, 2300, 90, 60], [1400, 2040, 90, 60], [1520, 2080, 90, 60],
    [1230, 2220, 100, 66], [4360, 1300, 90, 60], [3000, 620, 90, 60], [1650, 620, 90, 60],
    [4100, 2280, 90, 60], [4450, 1480, 100, 66],
  ];
  for (const [x, y, w, h] of rocks) {
    b.solid(x, y, w, h, 'rock');
    if (w >= 100) b.prop('boulder', x + w / 2, y + h + 10, { height: 114 + Math.round(rng() * 26), flip: rng() < 0.5 });
    else b.prop('rock_cluster', x + w / 2, y + h + 8, { height: 84 + Math.round(rng() * 18), flip: rng() < 0.5 });
  }

  // Keep vegetation off paths, trails and the building shell.
  const trailRects: Rect[] = [
    ...pathRects([[2420, 2480], [2430, 2350], [2430, 2120], [2420, 1960]], 104),
    ...pathRects([[1750, 2140], [1450, 2140], [1300, 2080], [1180, 1900], [1120, 1720], [1060, 1560], [1050, 1450]], 104),
    ...pathRects([[1050, 1450], [1150, 1450], [1250, 1450], [1250, 1250], [1250, 1050], [1150, 950], [1000, 820], [950, 650], [1050, 550], [1250, 550], [1500, 550], [1900, 550], [2400, 550], [2860, 550], [3300, 550], [3600, 580], [3780, 700], [3870, 840], [3920, 1060], [3900, 1260], [3900, 1460], [3880, 1660], [3850, 1850], [3810, 2040], [3680, 2130], [3500, 2210], [3300, 2250], [3050, 2260], [2700, 2280], [2450, 2350]], 100),
    ...pathRects([[1810, 500], [2000, 510], [2200, 520], [2450, 550]], 84),
  ];
  scatter(
    b,
    0x22c0ffee,
    [
      { x: 300, y: 1200, w: 600, h: 1100, count: 4, pool: 'garden' },
      { x: 320, y: 300, w: 620, h: 600, count: 4, pool: 'forest' },
      { x: 1100, y: 480, w: 2900, h: 120, count: 4, pool: 'forest' },
      { x: 4460, y: 900, w: 260, h: 1100, count: 4, pool: 'forest' },
      { x: 3880, y: 2380, w: 640, h: 240, count: 3, pool: 'forest' },
      { x: 500, y: 2360, w: 1000, h: 260, count: 3, pool: 'forest' },
      { x: 1720, y: 2080, w: 220, h: 380, count: 3, pool: 'garden' },
      { x: 3140, y: 2140, w: 220, h: 340, count: 3, pool: 'garden' },
      { x: 1620, y: 2440, w: 600, h: 160, count: 3, pool: 'garden' },
      { x: 2920, y: 2480, w: 700, h: 140, count: 3, pool: 'garden' },
      { x: 4380, y: 1300, w: 120, h: 800, count: 3, pool: 'edge' },
    ],
    trailRects,
  );

  return {
    id: b.id,
    chapter: b.chapter,
    title: b.title,
    width: b.width,
    height: b.height,
    entry: { x: ENTRY.x, y: ENTRY.y, facing: -Math.PI / 2 },
    props: b.props,
    obstacles: b.obstacles,
    hideZones: b.hideZones,
    lights: b.lights,
    interactables: b.interactables,
    safehouses: b.safehouses,
    npcs: b.npcs,
    caches: b.caches,
    nests: b.nests,
    spawns: b.spawns,
    anchors: b.anchors,
    atmosphere: {
      baseRain: 0.86,
      baseFog: 0.42,
      groundTint: '#27313f',
      ambientWind: 0.62,
      music: 'night',
    },
  };
}

/* ========================================================================== */
/*  CHAPTER 3 — 诱饵站与码头 (5000 × 2800)                                    */
/* ========================================================================== */

function buildCh3(): V2MapDef {
  const b = new Builder('ch3', 3, '诱饵站与码头', 5000, 2800);
  const rng = mulberry32(0x3c4d5e);

  const ENTRY = { x: 430, y: 1560 };
  b.anchor('start', ENTRY.x, ENTRY.y);
  b.anchor('entry', ENTRY.x, ENTRY.y);
  b.anchor('perimeter_gate', 754, 1570);
  b.anchor('fence', 754, 900);
  b.anchor('perimeter_fence', 754, 1000);
  b.anchor('shed', 1070, 1425);
  b.anchor('maintenance', 1070, 1425);
  b.anchor('maintenance_yard', 1150, 1600);
  b.anchor('lure', 1840, 1300);
  b.anchor('lure_station', 1840, 1300);
  b.anchor('power', 2180, 1230);
  b.anchor('breaker', 2180, 1230);
  b.anchor('arena', 2750, 1450);
  b.anchor('brawl', 2750, 1450);
  b.anchor('trex_lair', 2700, 1320);
  b.anchor('broadcast_tower', 3060, 650);
  b.anchor('radio_tower', 3060, 650);
  b.anchor('broadcast', 3060, 650);
  b.anchor('dock', 3860, 2050);
  b.anchor('dock_office', 3845, 1925);
  b.anchor('gate', 4130, 2150);
  b.anchor('pier', 4350, 2150);
  b.anchor('boat', 4630, 2190);
  b.anchor('exit', 4630, 2190);
  b.anchor('shore', 4380, 2480);
  b.anchor('sea', 4760, 2360);
  b.anchor('herbivore_paddock', 1650, 2380);
  b.anchor('supply_zone', 4010, 2185);
  b.anchor('ahai', 1710, 1470);
  b.anchor('ahai-dock', 3930, 2105);
  b.anchor('node-grant:3', 3920, 2070);
  b.anchor('node-sattler:3', 4040, 2010);
  b.anchor('node-malcolm:3', 3160, 700);
  b.anchor('node-muldoon:3', 1950, 1280);

  /* ============================== ENTRY + PERIMETER FENCE ============================== */

  // Entry pocket west of the perimeter gate.
  b.solid(280, 1700, 190, 100, 'truck');
  b.prop('truck', 375, 1800, { height: 188, flip: true });
  b.breakable(300, 1430, 90, 40, 'barricade');
  b.prop('barricade', 345, 1470, { height: 86 });
  b.flood(575, 1440, '#ffe0b0', 300);
  b.lamp(600, 1610, LIGHT.WARM, 270);
  b.prop('trail_sign', 640, 1510, { height: 94 });
  b.prop('supply_crate', 520, 1660, { height: 82, flip: true });
  b.prop('fuel_drum', 470, 1470, { height: 104 });
  b.hide(330, 1600, 130, 80, 'shadow');
  b.hide(620, 1740, 130, 80, 'grass');

  // Perimeter fence: x 740–768, y 300–1480 and y 1660–2500; gate gap y 1480–1660.
  fenceRun(b, 740, 300, 28, 1180, { kind: 'electric', postStep: 220, propStep: 280 });
  fenceRun(b, 740, 1660, 28, 840, { kind: 'electric', postStep: 220, propStep: 280 });
  b.prop('fence_gate', 754, 1580, { height: 180 });
  b.prop('paddock_sign', 850, 1650, { height: 132 });

  /* ================================ MAINTENANCE YARD ================================ */

  b.solid(900, 1340, 340, 170, 'maintenance-shed');
  b.prop('maintenance_shed', 1070, 1510, { height: 350 });
  b.solid(1400, 1380, 100, 70, 'container');
  b.prop('container', 1450, 1450, { height: 188 });
  b.solid(1440, 1600, 100, 70, 'container');
  b.prop('container', 1490, 1670, { height: 186, flip: true });
  b.solid(960, 1820, 190, 100, 'truck');
  b.prop('truck', 1055, 1920, { height: 186, flip: true });
  b.prop('generator', 1320, 1600, { height: 130 });
  b.prop('fuel_drum', 1300, 1410, { height: 104 });
  b.prop('fuel_drum', 1332, 1432, { height: 100, flip: true });
  b.prop('fuel_drum', 1372, 1404, { height: 102 });
  b.prop('supply_crate', 930, 1516, { height: 80 });
  b.flood(1000, 1640, '#ffe0b0', 340);
  b.lamp(1180, 1590, LIGHT.WARM, 280);
  b.hide(880, 1720, 130, 80, 'shadow');
  b.hide(1320, 1860, 130, 80, 'grass');
  b.hide(1560, 1300, 130, 80, 'shadow');

  /* ================================== LURE STATION ================================== */

  b.solid(1810, 1060, 80, 60, 'lure-tower');
  b.prop('lure_tower', 1850, 1120, { height: 420 });
  b.solid(1700, 1220, 80, 60, 'lure-console');
  b.prop('lure_console', 1740, 1280, { height: 120 });
  b.breakable(1940, 1440, 100, 70, 'tent', true);
  b.prop('tent', 1990, 1510, { height: 160 });
  b.solid(1620, 1380, 70, 50, 'generator');
  b.prop('generator', 1655, 1430, { height: 128 });
  b.prop('supply_crate', 1900, 1482, { height: 80 });
  b.prop('supply_crate', 2010, 1370, { height: 74, flip: true });
  b.flood(1760, 1500, '#ffe3b8', 340);
  b.light(1850, 1070, 'emergency', LIGHT.RED, 190, 0.85, 0.14);
  b.light(1870, 1360, 'facility', '#ffd9a0', 260, 0.85, 0.05);
  b.hide(1800, 1170, 130, 70, 'shadow');
  b.hide(1620, 1430, 120, 70, 'grass');

  /* ===================================== ARENA ===================================== */

  // Electric brawl arena: x 2250–3280, y 1030–1900. Gates: west y 1500–1700, east y 1600–1780,
  // south opening x 2520–3000 onto the dock road.
  fenceRun(b, 2220, 1000, 1080, 28, { kind: 'electric', postStep: 190, propStep: 240 }); // north
  fenceRun(b, 2220, 1000, 28, 500, { kind: 'electric', postStep: 190, propStep: 240 }); // west upper
  fenceRun(b, 2220, 1700, 28, 228, { kind: 'electric', postStep: 190, propStep: 240 }); // west lower
  fenceRun(b, 3272, 1000, 28, 600, { kind: 'electric', postStep: 190, propStep: 240 }); // east upper
  fenceRun(b, 3272, 1780, 28, 148, { kind: 'electric', postStep: 190, propStep: 240 }); // east lower
  fenceRun(b, 2220, 1900, 300, 28, { kind: 'electric', postStep: 190, propStep: 240 }); // south-west
  fenceRun(b, 3000, 1900, 300, 28, { kind: 'electric', postStep: 190, propStep: 240 }); // south-east

  // Fence breaker substation (outside the west fence, near the west gate).
  b.prop('breaker_box', 2168, 1090, { height: 112 });
  b.solid(2140, 1050, 56, 40, 'breaker-box');
  b.prop('generator', 2090, 1150, { height: 128 });
  b.prop('paddock_sign', 2140, 1720, { height: 136 });

  // Arena interior: mostly open mud/dirt for the T-Rex & raptor brawl; cover at the edges.
  b.solid(2400, 1260, 160, 90, 'truck');
  b.prop('truck', 2480, 1350, { height: 188, flip: true });
  b.breakable(2260, 1820, 90, 40, 'barricade');
  b.prop('barricade', 2305, 1860, { height: 86 });
  b.low(3060, 1400, 100, 40, 'sandbag');
  b.prop('sandbag', 3110, 1440, { height: 64 });
  b.breakable(3180, 1860, 90, 40, 'barricade');
  b.prop('barricade', 3225, 1900, { height: 86, flip: true });
  b.prop('mud_pool', 2500, 1420, { layer: 'ground', alpha: 0.92 });
  b.prop('mud_pool', 2900, 1600, { layer: 'ground', alpha: 0.9 });
  b.prop('mud_pool', 3080, 1820, { layer: 'ground', alpha: 0.88 });
  b.prop('mud_pool', 2340, 1520, { layer: 'ground', alpha: 0.86 });
  b.prop('bone_pile', 2980, 1780, { height: 58 });
  b.prop('bone_pile', 3180, 1660, { height: 56, flip: true });
  b.prop('dead_tree', 2320, 1340, { height: 310 });
  b.prop('nest_raptor', 3080, 1700, { height: 62 });
  b.prop('floodlight', 2196, 1960, { height: 216 });
  b.light(2196, 1784, 'facility', '#ffe0b0', 360, 0.95, 0.05);
  b.flood(3330, 1560, '#ffe0b0', 340);
  b.prop('explosive_barrel', 2590, 1460, { height: 102 });
  b.prop('explosive_barrel', 2930, 1730, { height: 102, flip: true });
  b.hide(2360, 1420, 130, 80, 'grass');
  b.hide(2700, 1780, 130, 80, 'shadow');
  b.hide(3140, 1500, 130, 80, 'grass');

  /* ================================= BROADCAST TOWER ================================= */

  b.solid(3030, 600, 60, 50, 'broadcast-tower');
  b.prop('radio_tower', 3060, 650, { height: 360 });
  b.prop('vc_radio_console', 3180, 670, { height: 110 });
  b.prop('vc_desk', 2990, 726, { height: 104 });
  b.prop('vc_monitor_wall', 3250, 640, { height: 190 });
  b.prop('generator', 2900, 640, { height: 128 });
  b.prop('supply_crate', 2880, 700, { height: 80, flip: true });
  b.flood(2820, 680, '#ffe0b0', 340);
  b.lamp(3230, 840, LIGHT.WARM, 280);
  b.light(3060, 480, 'emergency', LIGHT.RED, 200, 0.85, 0.12);
  b.hide(2960, 860, 130, 80, 'shadow');
  b.hide(2740, 660, 130, 80, 'grass');

  /* =================================== DOCK / PIER =================================== */

  b.solid(3700, 1830, 290, 190, 'dock-office');
  b.prop('dock_office', 3845, 2020, { height: 360 });
  b.solid(4260, 1940, 80, 60, 'dock-crane');
  b.prop('dock_crane', 4300, 2000, { height: 440 });
  b.breakable(4110, 1900, 90, 70, 'tent', true);
  b.prop('tent', 4155, 1970, { height: 158, flip: true });
  b.solid(3560, 2260, 110, 80, 'container');
  b.prop('container', 3615, 2340, { height: 188 });
  b.solid(3900, 2300, 100, 70, 'container');
  b.prop('container', 3950, 2370, { height: 186, flip: true });
  b.solid(4100, 2320, 110, 80, 'container');
  b.prop('container', 4155, 2400, { height: 190 });
  b.solid(3720, 2260, 180, 95, 'truck');
  b.prop('truck', 3810, 2355, { height: 188, flip: true });
  b.low(4160, 2220, 100, 40, 'sandbag');
  b.prop('sandbag', 4210, 2260, { height: 64 });
  b.solid(4390, 1800, 90, 60, 'coast-rock');
  b.prop('coast_rocks', 4435, 1860, { height: 128 });
  b.solid(4440, 2440, 100, 66, 'coast-rock');
  b.prop('coast_rocks', 4490, 2506, { height: 132, flip: true });

  // Pier & boat (art-world paints the sea east/south of the shoreline).
  b.prop('dock_pier', 4400, 2212, { height: 150, layer: 'ground' });
  b.prop('dock_boat', 4700, 2240, { height: 262 });
  b.prop('dock_gate', 4140, 2134, { height: 218 });
  b.prop('rope_coil', 4200, 2192, { height: 56 });
  b.prop('rope_coil', 4590, 2216, { height: 56, flip: true });
  b.prop('life_ring', 4460, 2196, { height: 60 });
  b.prop('life_ring', 4620, 2168, { height: 60, flip: true });
  b.prop('fuel_drum', 3680, 2000, { height: 104 });
  b.prop('fuel_drum', 3716, 2012, { height: 100, flip: true });
  b.prop('supply_crate', 3640, 2050, { height: 80 });
  b.prop('vc_fuse_box', 4070, 2060, { height: 118 });
  b.prop('medkit_box', 4090, 2040, { height: 56 });
  b.lamp(3780, 2170, LIGHT.DOCK, 290);
  b.flood(3980, 2230, '#ffd27a', 360, 'dock');
  b.flood(4330, 2080, '#ffd27a', 340, 'dock');
  b.light(4700, 2110, 'dock', LIGHT.DOCK, 240, 0.9, 0.08);
  b.hide(4020, 2400, 120, 76, 'shadow');
  b.hide(4290, 2050, 130, 80, 'shadow');
  b.hide(3560, 1860, 120, 70, 'shadow');

  // Beach dressing (non-blocking props along the shoreline).
  b.prop('driftwood', 4300, 2450, { height: 80 });
  b.prop('driftwood', 4360, 2530, { height: 78, flip: true });
  b.prop('driftwood', 4560, 2580, { height: 80 });
  b.prop('mud_pool', 4240, 2490, { layer: 'ground', alpha: 0.86 });
  b.prop('coast_rocks', 4760, 2540, { height: 124, flip: true });
  b.prop('coast_rocks', 4860, 2440, { height: 120 });
  b.prop('coast_rocks', 4880, 2220, { height: 118, flip: true });
  b.prop('coast_rocks', 4870, 1980, { height: 122 });
  b.prop('coast_rocks', 4870, 1720, { height: 120, flip: true });
  b.prop('coast_rocks', 4840, 1440, { height: 118 });
  b.prop('coast_rocks', 4720, 2700, { height: 124, flip: true });
  b.prop('coast_rocks', 4640, 2640, { height: 118 });

  // Supply drop / staging crates at the dock yard.
  b.prop('supply_crate', 4000, 2200, { height: 82 });
  b.prop('supply_crate', 4040, 2214, { height: 78, flip: true });
  b.prop('explosive_barrel', 4340, 2320, { height: 102, flip: true });

  /* ================================ HERBIVORE PADDOCK ================================ */

  b.prop('nest_herbivore', 1520, 2520, { height: 78 });
  b.prop('mud_pool', 1700, 2480, { layer: 'ground', alpha: 0.86 });
  b.prop('mud_pool', 1960, 2460, { layer: 'ground', alpha: 0.84 });
  b.prop('grass_clump', 1460, 2420, { height: 56 });
  b.prop('grass_clump', 1800, 2440, { height: 54, flip: true });
  b.prop('grass_clump', 1960, 2360, { height: 56 });
  b.prop('tree_large', 1260, 2500, { height: 350 });
  b.prop('palm', 2040, 2520, { height: 300, flip: true });
  b.solid(1360, 2560, 100, 66, 'boulder');
  b.prop('boulder', 1410, 2626, { height: 126 });
  b.solid(1960, 2370, 100, 66, 'rock');
  b.prop('rock_cluster', 2010, 2442, { height: 94, flip: true });
  b.hide(1560, 2320, 150, 90, 'grass');
  b.hide(1840, 2460, 140, 86, 'grass');

  /* =============================== INTERACTABLES =============================== */

  // Main story (lure → breaker → console → gate → boat).
  b.interact('main:3:lure', 1800, 1410, { kind: 'main', label: '到达诱饵站与阿海会合', prompt: '与阿海会合', radius: 95, anchor: 'main:3:lure' });
  b.interact('main:3:breaker', 2180, 1230, { kind: 'main', label: '围栏电闸', prompt: '合上围栏电闸', radius: 95, anchor: 'main:3:breaker' });
  b.interact('main:3:console', 1740, 1340, { kind: 'main', label: '诱饵广播控制台', prompt: '启动诱饵广播', radius: 95, anchor: 'main:3:console' });
  b.interact('main:3:gate', 4130, 2150, { kind: 'main', label: '码头闸门', prompt: '打开码头闸门', radius: 95, anchor: 'main:3:gate' });
  b.interact('main:3:boat', 4630, 2190, { kind: 'exit', label: '登船', prompt: '登船撤离', radius: 100, anchor: 'main:3:boat' });

  // Archives.
  b.interact('archive:ch3-1', 980, 1580, { kind: 'archive', label: '围栏维护手册', prompt: '查看围栏维护手册', anchor: 'archive:ch3-1' });
  b.interact('archive:ch3-2', 3760, 2080, { kind: 'archive', label: '码头调度单', prompt: '查看码头调度单', anchor: 'archive:ch3-2' });
  b.interact('archive:ch3-3', 2940, 700, { kind: 'archive', label: '最后的园区广播', prompt: '查看最后的园区广播', anchor: 'archive:ch3-3' });

  // Optional logs.
  b.interact('log:ch3:1', 1880, 1240, { kind: 'log', label: '诱饵站交接条', prompt: '阅读诱饵站交接条', anchor: 'log:ch3:1' });
  b.interact('log:ch3:2', 3880, 2180, { kind: 'log', label: '码头理货单', prompt: '阅读码头理货单', anchor: 'log:ch3:2' });

  // Side-quest targets.
  b.interact('sq:ch3-01:fuel', 1340, 1470, { kind: 'quest', label: '燃料桶', prompt: '取燃料桶', anchor: 'sq:ch3-01:fuel' });
  b.interact('sq:ch3-01:fuse', 4070, 2110, { kind: 'quest', label: '码头配电箱保险丝', prompt: '取码头配电箱保险丝', anchor: 'sq:ch3-01:fuse' });
  b.interact('sq:ch3-02:rope-a', 4080, 2200, { kind: 'quest', label: '跳板缆绳 A', prompt: '整理跳板缆绳 A', anchor: 'sq:ch3-02:rope-a' });
  b.interact('sq:ch3-02:rope-b', 4380, 2200, { kind: 'quest', label: '登船通道缆绳 B', prompt: '整理登船通道缆绳 B', anchor: 'sq:ch3-02:rope-b' });
  b.interact('sq:ch3-03:core', 1480, 1720, { kind: 'quest', label: '旧数据核心', prompt: '取旧数据核心', anchor: 'sq:ch3-03:core' });
  b.interact('sq:ch3-03:uplink', 3250, 780, { kind: 'quest', label: '上行链路机柜', prompt: '接入上行链路', anchor: 'sq:ch3-03:uplink' });
  b.interact('sq:ch3-03:antenna', 3050, 770, { kind: 'quest', label: '广播天线馈线', prompt: '调试广播天线', anchor: 'sq:ch3-03:antenna' });

  // Personal nodes.
  b.interact('node:grant:3', 3920, 2070, { kind: 'node', label: '登船名单', prompt: '查看码头登船名单', anchor: 'node-grant:3' });
  b.interact('node:sattler:3', 4040, 2010, { kind: 'node', label: '最后处置', prompt: '在码头急救点做最后处置', anchor: 'node-sattler:3' });
  b.interact('node:malcolm:3', 3160, 700, { kind: 'node', label: '最后的广播', prompt: '在广播塔完成最后的广播', anchor: 'node-malcolm:3' });
  b.interact('node:muldoon:3', 1950, 1280, { kind: 'node', label: '诱饵与猎场', prompt: '布置诱饵与猎场', anchor: 'node-muldoon:3' });

  // Marker-only POIs.
  b.poi('poi:ch3:arena', '乱斗场', 2620, 1100);
  b.poi('poi:ch3:broadcast-tower', '广播塔', 2880, 800);
  b.poi('poi:ch3:herbivore-paddock', '草坡围场', 1650, 2380);
  b.poi('poi:ch3:beach', '岸滩', 4200, 2460);
  b.poi('poi:ch3:perimeter-gate', '周界闸门', 820, 1500);

  /* ================================ SAFEHouses / NPCs ================================ */

  b.safehouse('ch3-lure', '诱饵站', 1870, 1360, 1870, 1360, 90);
  b.anchor('safehouse-lure', 1870, 1360);
  b.safehouse('ch3-dock', '码头调度室', 3845, 2075, 3845, 2075, 90);
  b.anchor('safehouse-dock', 3845, 2075);

  b.npc('ahai', 1710, 1470, 0.55);
  b.anchor('npc-ahai', 1710, 1470);

  /* ================================== CACHES ================================== */

  // Weapons — all six obtainable in ch3.
  b.cache('ch3-w-stun', 880, 1580, { kind: 'weapon', weapon: 'stun', label: '维护棚电击器（工具武器）' });
  b.cache('ch3-w-tranq', 1120, 1620, { kind: 'weapon', weapon: 'tranq', label: '维护场麻醉枪（兽医捕获组）' });
  b.cache('ch3-w-flare', 2010, 1220, { kind: 'weapon', weapon: 'flare', label: '诱饵站信号枪' });
  b.cache('ch3-w-rifle', 3600, 2130, { kind: 'weapon', weapon: 'rifle', label: '码头武器箱 · 狩猎步枪' });
  b.cache('ch3-w-shotgun', 3820, 2160, { kind: 'weapon', weapon: 'shotgun', label: '码头武器箱 · 霰弹枪' });
  b.cache('ch3-w-pistol', 3950, 2200, { kind: 'weapon', weapon: 'pistol', label: '码头调度室备用手枪' });

  // Ammo.
  b.cache('ch3-a-pistol-maint', 1000, 1700, { kind: 'ammo', ammo: 'ammo_pistol', ammoAmount: 18, label: '9mm 手枪弹 ×18' });
  b.cache('ch3-a-pistol-lure', 1690, 1300, { kind: 'ammo', ammo: 'ammo_pistol', ammoAmount: 12, label: '9mm 手枪弹 ×12' });
  b.cache('ch3-a-pistol-dock', 4180, 2090, { kind: 'ammo', ammo: 'ammo_pistol', ammoAmount: 18, label: '9mm 手枪弹 ×18' });
  b.cache('ch3-a-shotgun-lure', 1780, 1600, { kind: 'ammo', ammo: 'ammo_shotgun', ammoAmount: 6, label: '霰弹 ×6' });
  b.cache('ch3-a-shotgun-dock', 4000, 2240, { kind: 'ammo', ammo: 'ammo_shotgun', ammoAmount: 8, label: '霰弹 ×8' });
  b.cache('ch3-a-rifle-maint', 1400, 1300, { kind: 'ammo', ammo: 'ammo_rifle', ammoAmount: 8, label: '步枪弹 ×8' });
  b.cache('ch3-a-rifle-dock', 3700, 2140, { kind: 'ammo', ammo: 'ammo_rifle', ammoAmount: 8, label: '步枪弹 ×8' });
  b.cache('ch3-a-tranq-maint', 1220, 1620, { kind: 'ammo', ammo: 'ammo_tranq', ammoAmount: 6, label: '麻醉镖 ×6' });
  b.cache('ch3-a-tranq-dock', 3520, 1860, { kind: 'ammo', ammo: 'ammo_tranq', ammoAmount: 6, label: '麻醉镖 ×6' });
  b.cache('ch3-a-flare-lure', 1600, 1540, { kind: 'ammo', ammo: 'ammo_flare', ammoAmount: 3, label: '信号弹 ×3' });
  b.cache('ch3-a-flare-dock', 4260, 2170, { kind: 'ammo', ammo: 'ammo_flare', ammoAmount: 3, label: '信号弹 ×3' });

  // Materials.
  b.cache('ch3-m-electronics-maint', 1260, 1680, { kind: 'material', material: 'electronics', materialAmount: 2, label: '电子元件 ×2' });
  b.cache('ch3-m-electronics-broadcast', 3340, 720, { kind: 'material', material: 'electronics', materialAmount: 2, label: '电子元件 ×2' });
  b.cache('ch3-m-metal-maint', 1180, 1700, { kind: 'material', material: 'metal', materialAmount: 2, label: '金属零件 ×2' });
  b.cache('ch3-m-metal-dock', 4350, 2260, { kind: 'material', material: 'metal', materialAmount: 2, label: '金属零件 ×2' });
  b.cache('ch3-m-cloth-lure', 1990, 1360, { kind: 'material', material: 'cloth', materialAmount: 2, label: '布料 ×2' });
  b.cache('ch3-m-cloth-dock', 4270, 2300, { kind: 'material', material: 'cloth', materialAmount: 2, label: '布料 ×2' });
  b.cache('ch3-m-chemicals-maint', 1560, 1480, { kind: 'material', material: 'chemicals', materialAmount: 2, label: '化学品 ×2' });
  b.cache('ch3-m-chemicals-dock', 4330, 2400, { kind: 'material', material: 'chemicals', materialAmount: 1, label: '化学品' });
  b.cache('ch3-m-wood-maint', 860, 1700, { kind: 'material', material: 'wood', materialAmount: 2, label: '木料 ×2' });
  b.cache('ch3-m-wood-lure', 1700, 1660, { kind: 'material', material: 'wood', materialAmount: 2, label: '木料 ×2' });

  // Supplies.
  b.cache('ch3-s-medkit-maint', 930, 1660, { kind: 'supplies', items: { medkit: 1 }, label: '医疗包' });
  b.cache('ch3-s-medkit-broadcast', 2860, 660, { kind: 'supplies', items: { medkit: 1 }, label: '医疗包' });
  b.cache('ch3-s-medkit-dock', 3640, 1980, { kind: 'supplies', items: { medkit: 1 }, label: '医疗包' });
  b.cache('ch3-s-battery-lure', 1660, 1200, { kind: 'supplies', items: { battery: 1 }, label: '电池' });
  b.cache('ch3-s-battery-broadcast', 2820, 740, { kind: 'supplies', items: { battery: 1 }, label: '电池' });
  b.cache('ch3-s-battery-dock', 4040, 2260, { kind: 'supplies', items: { battery: 1 }, label: '电池' });
  b.cache('ch3-s-decoy-lure', 2120, 1500, { kind: 'supplies', items: { decoy: 1 }, label: '诱饵' });
  b.cache('ch3-s-decoy-dock', 3980, 2130, { kind: 'supplies', items: { decoy: 1 }, label: '诱饵' });
  b.cache('ch3-s-trap-maint', 1220, 1880, { kind: 'supplies', items: { trap: 1 }, label: '捕兽夹' });
  b.cache('ch3-s-trap-dock', 4280, 2370, { kind: 'supplies', items: { trap: 1 }, label: '捕兽夹' });
  b.cache('ch3-s-partbarricade-dock', 3700, 2050, { kind: 'supplies', items: { part_barricade: 1 }, label: '路障部件' });
  b.cache('ch3-s-partlight-maint', 1280, 1560, { kind: 'supplies', items: { part_light: 1 }, label: '照明部件' });

  /* ================================== NESTS ================================== */

  b.nest('nest:ch3:raptor', 'raptor', 3080, 1680, 180, '迅猛龙巢 · 乱斗场');
  b.nest('nest:ch3:dilo', 'dilophosaurus', 1380, 1780, 160, '双脊龙巢 · 维护场');
  b.anchor('nest-raptor', 3080, 1680);
  b.anchor('nest-dilo', 1380, 1780);
  b.prop('nest_dilo', 1380, 1796, { height: 66 });

  /* ================================== SPAWNS ================================== */

  // T-Rex boss (predawn/dawn): lured into the arena, then ranges across the road toward the dock.
  b.spawn({
    id: 'ch3-trex', species: 'trex', x: 2700, y: 1320, behavior: 'boss', radius: 1150, phases: ['predawn', 'dawn'],
    waypoints: [
      { x: 2700, y: 1320 }, { x: 2460, y: 1520 }, { x: 2520, y: 1760 }, { x: 2740, y: 1850 },
      { x: 2760, y: 1980 }, { x: 2760, y: 2100 }, { x: 3180, y: 2120 }, { x: 3480, y: 2100 },
      { x: 3570, y: 1940 }, { x: 3150, y: 2110 }, { x: 2760, y: 2100 }, { x: 2700, y: 1850 },
      { x: 2470, y: 1600 }, { x: 2850, y: 1300 },
    ],
  });
  // Raptor pack in the arena (always active; the brawl draws them toward the fence).
  b.spawn({
    id: 'ch3-raptor-1', species: 'raptor', x: 2640, y: 1400, behavior: 'patrol', radius: 220, group: 'ch3-raptors',
    waypoints: [{ x: 2640, y: 1400 }, { x: 2540, y: 1500 }, { x: 2680, y: 1580 }, { x: 2780, y: 1460 }],
  });
  b.spawn({
    id: 'ch3-raptor-2', species: 'raptor', x: 2860, y: 1520, behavior: 'patrol', radius: 220, group: 'ch3-raptors',
    waypoints: [{ x: 2860, y: 1520 }, { x: 2780, y: 1640 }, { x: 2900, y: 1720 }, { x: 2960, y: 1560 }],
  });
  b.spawn({
    id: 'ch3-raptor-3', species: 'raptor', x: 3060, y: 1640, behavior: 'patrol', radius: 200, group: 'ch3-raptors',
    waypoints: [{ x: 3060, y: 1640 }, { x: 2960, y: 1740 }, { x: 3120, y: 1780 }, { x: 3160, y: 1620 }],
  });
  b.spawn({
    id: 'ch3-raptor-4', species: 'raptor', x: 2500, y: 1740, behavior: 'hunt', radius: 260, group: 'ch3-raptors',
    waypoints: [{ x: 2500, y: 1740 }, { x: 2420, y: 1640 }, { x: 2560, y: 1580 }, { x: 2620, y: 1680 }],
  });
  // Dilos in the maintenance yard.
  b.spawn({
    id: 'ch3-dilo-1', species: 'dilophosaurus', x: 1340, y: 1760, behavior: 'patrol', radius: 150, group: 'ch3-dilos',
    waypoints: [{ x: 1340, y: 1760 }, { x: 1280, y: 1840 }, { x: 1420, y: 1820 }, { x: 1300, y: 1680 }],
  });
  b.spawn({
    id: 'ch3-dilo-2', species: 'dilophosaurus', x: 1420, y: 1840, behavior: 'hunt', radius: 170, group: 'ch3-dilos',
    waypoints: [{ x: 1420, y: 1840 }, { x: 1520, y: 1780 }, { x: 1500, y: 1880 }],
  });
  // Herbivores on the grass slope / shoreline paddock.
  b.spawn({
    id: 'ch3-brach-1', species: 'brachiosaurus', x: 1480, y: 2340, behavior: 'ambient', radius: 220, group: 'ch3-brach',
    phases: ['predawn', 'dawn'], waypoints: [{ x: 1480, y: 2340 }, { x: 1640, y: 2280 }, { x: 1580, y: 2420 }],
  });
  b.spawn({
    id: 'ch3-brach-2', species: 'brachiosaurus', x: 1760, y: 2280, behavior: 'ambient', radius: 200, group: 'ch3-brach',
    phases: ['predawn', 'dawn'], waypoints: [{ x: 1760, y: 2280 }, { x: 1900, y: 2340 }, { x: 1700, y: 2380 }],
  });
  b.spawn({
    id: 'ch3-trike-1', species: 'triceratops', x: 1600, y: 2420, behavior: 'ambient', radius: 200, group: 'ch3-trike',
    phases: ['predawn', 'dawn'], waypoints: [{ x: 1600, y: 2420 }, { x: 1700, y: 2500 }, { x: 1500, y: 2480 }],
  });
  b.spawn({
    id: 'ch3-trike-2', species: 'triceratops', x: 1880, y: 2400, behavior: 'ambient', radius: 200, group: 'ch3-trike',
    phases: ['predawn', 'dawn'], waypoints: [{ x: 1880, y: 2400 }, { x: 1900, y: 2460 }, { x: 1780, y: 2460 }],
  });

  /* ======================== FOREST + ROCKS + SCATTER ======================== */

  const forestBlocks: Array<[number, number, number, number]> = [
    // NW quadrant (above maintenance yard)
    [80, 80, 300, 380], [380, 80, 320, 300], [700, 80, 320, 300], [1020, 80, 320, 260],
    [80, 460, 260, 400], [80, 860, 240, 400], [340, 860, 260, 240],
    // north strip behind broadcast tower
    [1400, 80, 400, 280], [1800, 80, 400, 300], [2200, 80, 400, 280], [2600, 80, 400, 250],
    [3000, 80, 400, 240], [3400, 80, 400, 240], [3800, 80, 400, 240], [4200, 80, 360, 220],
    // NE corner / east ridge
    [4440, 300, 360, 420], [4640, 740, 180, 480], [3820, 620, 260, 280], [3880, 960, 220, 300],
    [3920, 1380, 240, 280], [3900, 1720, 260, 200],
    // west rim & SW
    [80, 1320, 120, 500], [80, 1860, 140, 420], [80, 2320, 160, 300], [240, 2000, 260, 240],
    [820, 2000, 360, 260], [2320, 2340, 280, 240], [3230, 2380, 280, 220],
    // broadcast surroundings
    [2380, 540, 280, 140],
    // south rim
    [80, 2640, 1150, 140], [1250, 2660, 1100, 120], [2380, 2660, 900, 120], [3300, 2640, 700, 140],
    [4030, 2620, 420, 160],
  ];
  for (const [x, y, w, h] of forestBlocks) forestBlock(b, rng, x, y, w, h);

  const rocks: Array<[number, number, number, number]> = [
    [220, 1250, 100, 66], [640, 1120, 100, 66], [1160, 1240, 90, 60], [1420, 1180, 90, 60],
    [2120, 960, 90, 60], [2260, 900, 100, 66], [2480, 900, 90, 60], [2700, 940, 90, 60],
    [3380, 900, 90, 60], [3540, 720, 100, 66], [3720, 1080, 100, 66], [3770, 1500, 100, 66],
    [3760, 1960, 90, 60], [3330, 1850, 90, 60], [3260, 2240, 90, 60], [3000, 2240, 100, 66],
    [2620, 2300, 100, 66], [2120, 2120, 90, 60], [2140, 2340, 100, 66], [1180, 2100, 90, 60],
    [940, 2200, 100, 66], [480, 1960, 100, 66], [260, 2140, 90, 60], [180, 2500, 100, 66],
    [2240, 2260, 100, 66], [3460, 2360, 100, 66], [4240, 2200, 90, 60], [4380, 1980, 90, 60],
    [4560, 1960, 90, 60], [4660, 2440, 100, 66], [4720, 2620, 90, 60], [4600, 2700, 90, 60],
    [3560, 2420, 90, 60], [1620, 1500, 100, 66], [1740, 1060, 90, 60], [2040, 1040, 90, 60],
    [420, 1060, 90, 60], [760, 1140, 100, 66], [1120, 1040, 90, 60], [1620, 960, 100, 66],
    [1740, 900, 90, 60], [2360, 700, 100, 66], [2800, 900, 90, 60], [3500, 1640, 90, 60],
    [2580, 680, 100, 66], [3460, 1300, 90, 60], [3420, 1180, 90, 60], [860, 1900, 90, 60],
    [1100, 2080, 90, 60], [2340, 2480, 100, 66], [3050, 2500, 90, 60], [3360, 2320, 100, 66],
  ];
  for (const [x, y, w, h] of rocks) {
    b.solid(x, y, w, h, 'rock');
    if (w >= 100) b.prop('boulder', x + w / 2, y + h + 10, { height: 114 + Math.round(rng() * 26), flip: rng() < 0.5 });
    else b.prop('rock_cluster', x + w / 2, y + h + 8, { height: 84 + Math.round(rng() * 18), flip: rng() < 0.5 });
  }

  // Keep vegetation off paths/trails and out of the sea/pier footprint.
  const trailRects: Rect[] = [
    ...pathRects([[430, 1560], [600, 1570], [754, 1570], [900, 1580], [1050, 1580], [1220, 1580], [1400, 1560], [1540, 1500], [1660, 1420], [1760, 1360]], 100),
    ...pathRects([[1840, 1480], [1860, 1650], [1900, 1780], [2040, 1980], [2300, 2070], [2750, 2120], [3150, 2100], [3480, 2070], [3660, 2080], [3860, 2120], [4050, 2140], [4130, 2150], [4260, 2150], [4400, 2160], [4560, 2190], [4640, 2190]], 100),
    ...pathRects([[1850, 1150], [1950, 1040], [2000, 950], [2200, 870], [2600, 830], [2880, 810], [3010, 760]], 96),
    ...pathRects([[3260, 800], [3450, 900], [3580, 1080], [3640, 1300], [3660, 1560], [3640, 1800], [3650, 1960], [3700, 2080]], 96),
    ...pathRects([[2080, 2080], [1980, 2220], [1840, 2320], [1700, 2380]], 92),
    ...pathRects([[900, 1380], [900, 1580]], 90),
  ];
  const avoid: Rect[] = [
    { x: 4500, y: 1250, w: 500, h: 1600 }, // sea (east)
    { x: 4380, y: 1700, w: 620, h: 1100 }, // sea / beach (south-east)
    { x: 4180, y: 2030, w: 560, h: 230 }, // pier & boat
  ];
  scatter(
    b,
    0x33c0ffee,
    [
      { x: 240, y: 1040, w: 420, h: 260, count: 4, pool: 'forest' },
      { x: 220, y: 1940, w: 520, h: 660, count: 6, pool: 'forest' },
      { x: 1040, y: 980, w: 460, h: 160, count: 4, pool: 'forest' },
      { x: 1420, y: 560, w: 2700, h: 260, count: 10, pool: 'forest' },
      { x: 3720, y: 1000, w: 660, h: 620, count: 8, pool: 'forest' },
      { x: 3560, y: 1640, w: 260, h: 380, count: 4, pool: 'forest' },
      { x: 2300, y: 2240, w: 860, h: 400, count: 7, pool: 'meadow' },
      { x: 1220, y: 2200, w: 840, h: 360, count: 6, pool: 'meadow' },
      { x: 4240, y: 2340, w: 340, h: 360, count: 6, pool: 'shore' },
      { x: 3200, y: 2240, w: 240, h: 300, count: 3, pool: 'meadow' },
      { x: 2080, y: 1680, w: 130, h: 260, count: 2, pool: 'edge' },
    ],
    [...trailRects, ...avoid],
  );

  return {
    id: b.id,
    chapter: b.chapter,
    title: b.title,
    width: b.width,
    height: b.height,
    entry: { x: ENTRY.x, y: ENTRY.y, facing: 0 },
    props: b.props,
    obstacles: b.obstacles,
    hideZones: b.hideZones,
    lights: b.lights,
    interactables: b.interactables,
    safehouses: b.safehouses,
    npcs: b.npcs,
    caches: b.caches,
    nests: b.nests,
    spawns: b.spawns,
    anchors: b.anchors,
    atmosphere: {
      baseRain: 0.3,
      baseFog: 0.38,
      groundTint: '#4a4c44',
      ambientWind: 0.45,
      music: 'dawn',
    },
  };
}


/* ========================================================================== */
/*  EXPORTS                                                                   */
/* ========================================================================== */

export const MAPS: Record<RegionId, V2MapDef> = {
  ch1: buildCh1(),
  ch2: buildCh2(),
  ch3: buildCh3(),
};
