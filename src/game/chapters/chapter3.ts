import { RADIO } from '../../content';
import type { MapDef, PropPlacement } from '../world-types';
import type { ChapterDef, PhaseDef } from './types';
import type { GameSession } from '../session';
import type { EnemyEntity } from '../session';

const P = (key: string, x: number, y: number, extra: Partial<PropPlacement> = {}): PropPlacement => ({ key, x, y, ...extra });
const O = (x: number, y: number, w: number, h: number, tag?: string) => ({ x, y, w, h, tag });

const LURE = { x: 1450, y: 860 };
const ARENA = { x: 1720, y: 900 };
const GATE = { x: 1960, y: 900 };
const BOAT = { x: 2210, y: 900 };
const MULDOON_SPOT = { x: 1150, y: 690 };
const MALCOLM_SPOT = { x: 1560, y: 800 };
const GRANT_SPOT = { x: 2070, y: 985 };
const SATTLER_SPOT = { x: 2160, y: 1000 };

export const CHAPTER_3_MAP: MapDef = {
  id: 'ch3-perimeter',
  theme: 'perimeter',
  title: '恐龙乱斗',
  width: 2400,
  height: 1400,
  margin: 42,
  rain: 0.9,
  obstacles: [
    // border
    O(120, 1100, 220, 260, 'forest'),
    O(300, 1260, 260, 180, 'forest'),
    O(650, 1300, 300, 160, 'forest'),
    O(1000, 1320, 300, 160, 'forest'),
    O(1400, 1280, 300, 180, 'forest'),
    O(1800, 1260, 300, 180, 'forest'),
    O(2160, 1220, 280, 160, 'forest'),
    O(2320, 1020, 160, 240, 'forest'),
    O(2320, 660, 160, 260, 'forest'),
    O(2260, 300, 240, 180, 'forest'),
    O(1900, 220, 280, 160, 'forest'),
    O(1540, 200, 280, 160, 'forest'),
    O(1180, 240, 280, 160, 'forest'),
    O(820, 160, 280, 160, 'forest'),
    O(420, 170, 250, 160, 'forest'),
    O(160, 440, 180, 220, 'forest'),
    // covers along the road
    O(560, 760, 160, 120, 'forest'),
    O(860, 860, 180, 130, 'forest'),
    O(1000, 720, 160, 110, 'forest'),
    O(1240, 520, 180, 120, 'forest'),
    O(1540, 640, 180, 120, 'forest'),
    O(1680, 1120, 200, 140, 'forest'),
    O(1980, 1100, 180, 120, 'forest'),
    O(2100, 700, 180, 130, 'forest'),
    O(1880, 640, 220, 120, 'forest'),
    O(740, 980, 180, 130, 'forest'),
  ],
  hideZones: [
    { x: 700, y: 570, w: 160, h: 92, kind: 'grass', alpha: 0.72 },
    { x: 1040, y: 630, w: 160, h: 90, kind: 'grass', alpha: 0.72 },
    { x: 1270, y: 730, w: 150, h: 86, kind: 'grass', alpha: 0.72 },
    { x: 1880, y: 990, w: 150, h: 86, kind: 'grass', alpha: 0.72 },
    { x: 2180, y: 760, w: 150, h: 86, kind: 'grass', alpha: 0.72 },
  ],
  props: [
    // start / visitor centre exit
    P('jeep_wreck', 470, 450, { height: 158, flip: true }),
    P('searchlight', 330, 470, { height: 200, glow: true }),
    P('paddock_sign', 520, 380, { height: 108 }),
    P('fence_segment', 420, 520, { width: 190, height: 90 }),
    P('crate', 300, 350, { height: 68 }),
    P('barrel', 600, 420, { height: 78 }),
    P('tree_large', 130, 1100, { height: 360 }),
    P('tree_large', 300, 1280, { height: 380 }),
    P('palm', 380, 1200, { height: 300 }),
    P('tree_large', 650, 1300, { height: 370 }),
    P('tree_large', 860, 1360, { height: 380 }),
    P('tree_large', 1000, 1320, { height: 370 }),
    P('palm', 1150, 1370, { height: 300 }),
    P('tree_large', 1400, 1280, { height: 380 }),
    P('tree_large', 1600, 1330, { height: 360 }),
    P('tree_large', 1800, 1260, { height: 380 }),
    P('palm', 1960, 1310, { height: 300 }),
    P('tree_large', 2160, 1220, { height: 370 }),
    P('tree_large', 2330, 1040, { height: 370 }),
    P('palm', 2330, 840, { height: 310 }),
    P('tree_large', 2320, 660, { height: 380 }),
    P('tree_large', 2280, 380, { height: 360 }),
    P('tree_large', 2240, 220, { height: 380 }),
    P('palm', 2040, 180, { height: 300 }),
    P('tree_large', 1900, 220, { height: 370 }),
    P('tree_large', 1720, 160, { height: 360 }),
    P('tree_large', 1540, 200, { height: 380 }),
    P('palm', 1360, 150, { height: 300 }),
    P('tree_large', 1180, 240, { height: 370 }),
    P('tree_large', 960, 130, { height: 360 }),
    P('tree_large', 820, 160, { height: 380 }),
    P('palm', 680, 130, { height: 300 }),
    P('tree_large', 420, 170, { height: 370 }),
    P('tree_large', 230, 250, { height: 350 }),
    P('tree_large', 160, 440, { height: 360 }),
    // road cover
    P('tree_large', 560, 760, { height: 330 }),
    P('bush', 620, 700),
    P('fern', 500, 700),
    P('tree_large', 860, 860, { height: 340 }),
    P('rock_large', 920, 800, { height: 108 }),
    P('fern', 800, 920),
    P('tree_large', 1000, 720, { height: 320 }),
    P('bush', 1060, 780),
    P('tree_large', 1240, 520, { height: 330 }),
    P('fern', 1300, 580),
    P('rock_large', 1180, 600, { height: 100 }),
    P('tree_large', 1540, 640, { height: 340 }),
    P('fern', 1600, 700),
    P('tree_large', 1880, 640, { height: 330 }),
    P('bush', 1810, 700),
    P('tree_large', 2100, 700, { height: 320 }),
    P('rock_large', 2180, 760, { height: 104 }),
    P('tree_large', 740, 980, { height: 330 }),
    P('fern', 680, 1020),
    P('tree_large', 1680, 1120, { height: 340 }),
    P('tree_large', 1980, 1100, { height: 330 }),
    P('crate', 1840, 1050, { height: 68 }),
    // random road lamps / fences
    P('lamp_post', 620, 430, { height: 250, glow: true }),
    P('lamp_post', 920, 610, { height: 250, glow: true }),
    P('lamp_post', 1210, 760, { height: 250, glow: true }),
    P('fence_post', 660, 340, { height: 100 }),
    P('fence_segment', 750, 345, { width: 170, height: 88 }),
    P('fence_broken', 880, 360, { width: 170, height: 90 }),
    P('fence_post', 980, 380, { height: 100 }),
    P('fence_segment', 1320, 860, { width: 170, height: 88 }),
    P('fence_post', 1220, 850, { height: 100 }),
    // lure station
    P('lure_station', 1490, 910, { height: 190, glow: true, glowColor: 0xff7a3c, glowScale: 200 }),
    P('breaker_box', 1370, 910, { height: 98 }),
    P('terminal', 1580, 850, { height: 100 }),
    P('searchlight', 1520, 965, { height: 205, glow: true }),
    P('crate', 1420, 815, { height: 66 }),
    P('barrel', 1460, 790, { height: 78 }),
    // arena / gate
    P('main_gate', 1960, 945, { height: 235, glow: true, glowColor: 0xffb45a, glowScale: 240 }),
    P('fence_post', 1860, 930, { height: 102 }),
    P('fence_segment', 1925, 935, { width: 150, height: 88 }),
    P('searchlight', 2010, 980, { height: 200, glow: true }),
    P('crate', 1900, 840, { height: 68 }),
    P('barrel', 2040, 860, { height: 78 }),
    // dock
    P('dock_plank', 2080, 900, { width: 170, height: 56, layer: 'ground' }),
    P('dock_plank', 2160, 900, { width: 170, height: 56, layer: 'ground' }),
    P('dock_plank', 2240, 900, { width: 170, height: 56, layer: 'ground' }),
    P('dock_boat', 2300, 900, { height: 280, glow: true, glowColor: 0xffd166, glowScale: 240 }),
    P('searchlight', 2260, 1000, { height: 205, glow: true }),
    P('lamp_post', 2040, 1000, { height: 250, glow: true }),
    P('crate', 2140, 1080, { height: 68 }),
    P('barrel', 2200, 1080, { height: 78 }),
    P('fence_segment', 2080, 760, { width: 180, height: 88 }),
  ],
  lights: [
    { x: 1490, y: 880, color: 0xff7a3c, size: 440, opacity: 0.34, flicker: 0.16, layer: 'ground' },
    { x: 1720, y: 900, color: 0xffd166, size: 360, opacity: 0.2, flicker: 0.12, layer: 'ground' },
    { x: 2230, y: 900, color: 0xffd166, size: 480, opacity: 0.32, flicker: 0.08, layer: 'ground' },
    { x: 260, y: 300, color: 0xffb45a, size: 320, opacity: 0.24, flicker: 0.1, layer: 'ground' },
  ],
};

function spawnDockNpcs(ctx: GameSession): void {
  ctx.spawnNpc('guard', 2125, 970, -1);
  if (ctx.character === 'grant') {
    ctx.spawnNpc('tim', 2052, 948, 1);
    ctx.spawnNpc('lex', 2078, 930, 1);
  }
}

function spawnAmbientTrex(ctx: GameSession): EnemyEntity {
  return ctx.spawnEnemy({
    kind: 'trex',
    x: 1830,
    y: 930,
    ai: 'ambient',
    faceX: -1,
    name: '霸王龙',
  });
}

function spawnArenaRaptors(ctx: GameSession, scripted: boolean): void {
  const positions = [
    { x: 1660, y: 870 },
    { x: 1720, y: 800 },
    { x: 1650, y: 965 },
  ];
  positions.forEach((pos, i) => {
    ctx.spawnEnemy({
      kind: 'raptor',
      x: pos.x,
      y: pos.y,
      ai: scripted ? 'scripted' : 'stalker',
      faceX: 1,
      invulnerable: scripted,
      custom: scripted ? { role: 'brawl-raptor', index: i } : undefined,
      name: '迅猛龙',
    });
  });
}

function brawlActors(ctx: GameSession): { trex: EnemyEntity | null; raptors: EnemyEntity[] } {
  const trex = ctx.enemies.find((e) => e.kind === 'trex' && e.alive) ?? null;
  const raptors = ctx.enemies.filter((e) => e.custom.role === 'brawl-raptor' && e.alive);
  return { trex, raptors };
}

function setupLureStation(ctx: GameSession): void {
  ctx.flags.breakerOn = false;
  ctx.flags.lureOn = false;
  ctx.addInteractable({
    id: 'ch3-breaker',
    x: 1370,
    y: 880,
    prompt: '合上围栏电闸',
    radius: 86,
    kind: 'main',
    marker: 'interact',
    markerSize: 30,
    enabled: () => !ctx.flags.breakerOn,
    onInteract: () => {
      ctx.flags.breakerOn = true;
      ctx.playSfx('zap', { volume: 0.62 });
      ctx.spawnSpark(1370, 900, 0xffe3a3, 8);
      ctx.spawnRing(1450, 880, 0xffd166, 120, 0.5);
      ctx.updateInteractable('ch3-breaker', { prompt: '围栏电闸（已合上）', enabled: () => false });
      ctx.toast('围栏电闸已合上：启动诱饵广播，把霸王龙引向迅猛龙群', 'success');
    },
  });
  ctx.addInteractable({
    id: 'ch3-lure-console',
    x: LURE.x + 8,
    y: LURE.y,
    prompt: '启动诱饵广播',
    disabledPrompt: '先合上围栏电闸',
    radius: 92,
    kind: 'main',
    marker: 'objective',
    markerSize: 38,
    enabled: () => Boolean(ctx.flags.breakerOn) && !ctx.flags.lureOn,
    onInteract: () => {
      if (!ctx.flags.breakerOn) return;
      ctx.flags.lureOn = true;
      ctx.playSfx('skill_malcolm', { volume: 0.8 });
      ctx.flashScreen(0xffa24c, 0.4, 0.35);
      ctx.shakeCamera(9, 0.5);
      ctx.spawnRing(ARENA.x, ARENA.y, 0xffd166, 240, 0.8);
      ctx.updateInteractable('ch3-lure-console', { prompt: '诱饵广播已启动', enabled: () => false });
      ctx.advancePhase();
    },
  });
}

function startBrawlActors(ctx: GameSession): void {
  ctx.flags.brawlT = 0;
  ctx.flags.brawlHit1 = false;
  ctx.flags.brawlHit2 = false;
  ctx.flags.brawlFxT = 0;
  spawnAmbientTrex(ctx);
  spawnArenaRaptors(ctx, true);
}

function updateBrawl(ctx: GameSession, dt: number): void {
  const t = (ctx.flags.brawlT as number) + dt;
  ctx.flags.brawlT = t;
  const { trex, raptors } = brawlActors(ctx);
  const introT = 0.9;
  const clashT = 2.6;
  if (trex) {
    // T-Rex charges from the gate side into the pack, then keeps wrestling.
    let tx = 1830;
    let ty = 930;
    let state: EnemyEntity['state'] = 'scripted';
    if (t < introT) {
      tx = 1830 - (t / introT) * 70;
      ty = 930 - (t / introT) * 20;
      state = 'scripted';
    } else if (t < 1.45) {
      tx = 1760 - ((t - introT) / 0.55) * 130;
      ty = 910 + Math.sin(t * 20) * 14;
      state = 'attack';
    } else if (t < clashT) {
      tx = 1630 + Math.sin(t * 3.2) * 55;
      ty = 910 + Math.cos(t * 2.7) * 34;
      state = (Math.sin(t * 9) > 0.1 ? 'attack' : 'scripted') as EnemyEntity['state'];
    } else {
      tx = 1715 + Math.sin(t * 1.1) * 60;
      ty = 905 + Math.cos(t * 1.4) * 34;
      state = Math.sin(t * 4.2) > 0.55 ? 'attack' : 'scripted';
    }
    trex.x = tx;
    trex.y = ty;
    trex.faceX = -1;
    trex.state = state;
    trex.baseAlpha = 1;
  }
  raptors.forEach((r, i) => {
    const orbit = t * (0.9 + i * 0.14) + i * 2.1;
    let rx = 1690 + Math.cos(orbit) * (70 + i * 16);
    let ry = 900 + Math.sin(orbit * 1.3) * (62 + i * 10);
    let state: EnemyEntity['state'] = 'scripted';
    if (t >= introT && t < 1.9) {
      // Raptors leap onto the charging T-Rex.
      const k = Math.min(1, (t - introT) / 0.5);
      rx = 1690 + i * 28 + k * 55;
      ry = 880 + (i - 1) * 36 - k * 14;
      state = 'attack';
    } else if (t >= 1.9 && t < clashT) {
      rx = 1700 + Math.sin(orbit * 1.6) * 72 + (i - 1) * 24;
      ry = 905 + Math.cos(orbit * 1.2) * 58 + (i - 1) * 22;
      state = 'attack';
    } else if (t >= clashT) {
      rx = 1730 + Math.cos(orbit * 1.4) * 82;
      ry = 905 + Math.sin(orbit * 1.1) * 58;
      state = Math.sin(t * 5 + i) > 0.3 ? 'attack' : 'scripted';
    }
    r.x = rx;
    r.y = ry;
    r.faceX = r.x < (trex?.x ?? 1720) ? 1 : -1;
    r.state = state;
    r.baseAlpha = 1;
  });

  // Clash beats and shockwaves.
  const dx = ctx.player.x - ARENA.x;
  const dy = ctx.player.y - ARENA.y;
  const distToArena = Math.hypot(dx, dy);
  if (!ctx.flags.brawlHit1 && t >= 1.15) {
    ctx.flags.brawlHit1 = true;
    ctx.playSfx('roar_trex', { volume: 0.9, rate: 0.95 });
    ctx.playSfx('roar_raptor', { volume: 0.6, rate: 1.1 });
    ctx.flashScreen(0xffe3a3, 0.35, 0.25);
    ctx.shakeCamera(14, 0.65);
    ctx.spawnRing(ARENA.x, ARENA.y, 0xffa24c, 270, 0.7);
    ctx.spawnSpark(ARENA.x, ARENA.y + 40, 0xffd166, 18);
    if (distToArena < 255) ctx.damagePlayer(16, { source: 'brawl' });
  }
  if (!ctx.flags.brawlHit2 && t >= 2.35) {
    ctx.flags.brawlHit2 = true;
    ctx.playSfx('roar_trex', { volume: 0.85, rate: 1.02 });
    ctx.shakeCamera(12, 0.55);
    ctx.flashScreen(0xff8a3c, 0.28, 0.22);
    ctx.spawnRing(ARENA.x, ARENA.y, 0xffd166, 250, 0.7);
    ctx.spawnSpark(ARENA.x - 30, ARENA.y + 30, 0xffe3a3, 14);
    if (distToArena < 265) ctx.damagePlayer(14, { source: 'brawl' });
  }
  // Ongoing dust/sparks while the brawl loops.
  ctx.flags.brawlFxT = Number(ctx.flags.brawlFxT ?? 0) - dt;
  if (ctx.flags.brawlFxT <= 0 && t > 2.5) {
    ctx.flags.brawlFxT = 0.55 + Math.random() * 0.4;
    const sx = ARENA.x + (Math.random() * 2 - 1) * 130;
    const sy = ARENA.y + (Math.random() * 2 - 1) * 70;
    ctx.spawnSpark(sx, sy + 30, Math.random() > 0.5 ? 0xffd166 : 0xff8a3c, 5);
    if (Math.random() > 0.68) ctx.shakeCamera(4 + Math.random() * 4, 0.25);
    if (Math.random() > 0.72) ctx.playSfx('roar_raptor', { volume: 0.28, rate: 0.9 + Math.random() * 0.3 });
  }
}

const PHASE_PERIMETER: PhaseDef = {
  id: 'perimeter',
  label: '围栏区主路',
  objective: '穿过围栏区，抵达诱饵站',
  objectiveDetail: '避开或击退巡游的迅猛龙；霸王龙守在通往码头的路上。',
  respawn: { x: 260, y: 260 },
  target: LURE,
  music: 'chase',
  rain: 0.9,
  enter: async (ctx) => {
    ctx.flags.breakerOn = false;
    ctx.flags.lureOn = false;
    ctx.flags.brawlT = 0;
    ctx.flags.gateOpen = false;
    spawnDockNpcs(ctx);
    spawnAmbientTrex(ctx);
    ctx.spawnEnemy({
      kind: 'raptor',
      x: 760,
      y: 590,
      ai: 'stalker',
      patrol: [
        { x: 760, y: 590 },
        { x: 920, y: 680 },
        { x: 1040, y: 600 },
        { x: 860, y: 500 },
      ],
      name: '迅猛龙',
    });
    ctx.spawnEnemy({
      kind: 'raptor',
      x: 1140,
      y: 740,
      ai: 'stalker',
      patrol: [
        { x: 1140, y: 740 },
        { x: 1280, y: 860 },
        { x: 1400, y: 880 },
        { x: 1300, y: 720 },
      ],
      name: '迅猛龙',
    });
    ctx.setObjective('穿过围栏区，抵达诱饵站', '避开或击退巡游的迅猛龙；霸王龙守在通往码头的路上。', LURE);
    ctx.setMusic('chase');
    ctx.setRain(0.9);
    if (ctx.shouldPlayIntro) {
      ctx.setCameraFocus(1800, 910, 0, 700);
      await ctx.talk('ch3_intro', { variant: 'cutscene' });
      ctx.clearCameraFocus();
      ctx.snapCameraToPlayer();
      ctx.queueRadio('ch3_perimeter');
    }
  },
  update: (ctx) => {
    if (Math.hypot(ctx.player.x - LURE.x, ctx.player.y - LURE.y) < 172) {
      ctx.advancePhase();
    }
  },
};

const PHASE_LURE: PhaseDef = {
  id: 'lure',
  label: '诱饵站',
  objective: '合上围栏电闸，启动诱饵广播',
  objectiveDetail: '完成后，霸王龙会被引向迅猛龙群；先完成专属目标与档案。',
  respawn: { x: 1400, y: 860 },
  target: { x: 1458, y: 860 },
  music: 'chase',
  rain: 0.9,
  enter: (ctx) => {
    spawnDockNpcs(ctx);
    spawnAmbientTrex(ctx);
    spawnArenaRaptors(ctx, true);
    setupLureStation(ctx);
    ctx.setObjective('合上围栏电闸，启动诱饵广播', '完成后，霸王龙会被引向迅猛龙群；先完成专属目标与档案。', { x: 1458, y: 860 });
    ctx.setMusic('chase');
    ctx.setRain(0.9);
    ctx.queueRadio('ch3_lure');
  },
  update: () => {
    // Advancing to the brawl is triggered by the lure console.
  },
};

const PHASE_BRAWL: PhaseDef = {
  id: 'brawl',
  label: '恐龙乱斗',
  objective: '趁乱冲向码头，登船撤离',
  objectiveDetail: '穿过恐龙混战，打开码头闸门，再登船；别忘了码头上的专属目标。',
  respawn: { x: 1400, y: 860 },
  target: GATE,
  music: 'climax',
  rain: 0.95,
  enter: async (ctx) => {
    ctx.flags.gateOpen = false;
    spawnDockNpcs(ctx);
    startBrawlActors(ctx);
    ctx.addInteractable({
      id: 'ch3-gate',
      x: GATE.x,
      y: GATE.y,
      prompt: '打开码头闸门',
      radius: 96,
      kind: 'main',
      marker: 'interact',
      markerSize: 36,
      onInteract: () => {
        ctx.flags.gateOpen = true;
        ctx.removeInteractable('ch3-gate');
        ctx.playSfx('trap', { volume: 0.7 });
        ctx.playSfx('zap', { volume: 0.5 });
        ctx.spawnSpark(GATE.x, GATE.y + 30, 0xffd166, 12);
        ctx.spawnRing(GATE.x, GATE.y, 0xffd166, 130, 0.55);
        ctx.shakeCamera(6, 0.35);
        ctx.setObjective('登上撤离船，离开努布拉岛', '打开闸门后，冲到船边按交互登船。', BOAT);
        ctx.updateInteractable('ch3-boat', { });
        ctx.queueRadio('ch3_dock');
        if (!ctx.run.personalNodes.every(Boolean)) ctx.queueRadio('ch3_node_missed');
        ctx.toast('码头闸门已打开——登上撤离船！', 'success');
      },
    });
    ctx.addInteractable({
      id: 'ch3-boat',
      x: BOAT.x,
      y: BOAT.y,
      prompt: '登船撤离',
      disabledPrompt: '先打开码头闸门',
      radius: 100,
      kind: 'main',
      marker: 'objective',
      markerSize: 38,
      enabled: () => Boolean(ctx.flags.gateOpen),
      onInteract: () => {
        ctx.setCameraFocus(2200, 900, 0, 660);
        ctx.finishChapter('ch3_escape');
      },
    });
    ctx.setObjective('趁乱冲向码头，登船撤离', '穿过恐龙混战，打开码头闸门，再登船；别忘了码头上的专属目标。', GATE);
    ctx.setMusic('climax');
    ctx.setRain(0.95);
    if (ctx.shouldPlayIntro) {
      ctx.setCameraFocus(1760, 900, 0, 690);
      await ctx.talk('ch3_brawl', { variant: 'cutscene' });
      ctx.clearCameraFocus();
      ctx.snapCameraToPlayer();
    }
    ctx.queueRadio('ch3_dock');
  },
  update: (ctx, dt) => {
    updateBrawl(ctx, dt);
  },
};

export const CHAPTER_3: ChapterDef = {
  id: 3,
  map: CHAPTER_3_MAP,
  phases: [PHASE_PERIMETER, PHASE_LURE, PHASE_BRAWL],
  archives: [
    { id: 'ch3-3', x: 620, y: 420 },
    { id: 'ch3-1', x: 1310, y: 770 },
    { id: 'ch3-2', x: 2110, y: 1040 },
  ],
  personalNodes: {
    grant: { kind: 'interact', x: GRANT_SPOT.x, y: GRANT_SPOT.y, prompt: '确认蒂姆与莱克斯登船', radius: 88 },
    sattler: { kind: 'interact', x: SATTLER_SPOT.x, y: SATTLER_SPOT.y, prompt: '为伤员做最后处置并送船', radius: 88 },
    malcolm: { kind: 'interact', x: MALCOLM_SPOT.x, y: MALCOLM_SPOT.y, prompt: '校准诱饵频率', radius: 88 },
    muldoon: { kind: 'interact', x: MULDOON_SPOT.x, y: MULDOON_SPOT.y, prompt: '布下最后一道陷阱', radius: 88 },
  },
  medkits: [
    { x: 820, y: 520 },
    { x: 1410, y: 950 },
    { x: 2060, y: 870 },
  ],
  baseMusic: 'chase',
  outroKey: 'ch3_escape',
  onPersonalNode: (ctx, index) => {
    if (ctx.character === 'muldoon' && index === 2) {
      ctx.queueRadio('ch3_trap');
      ctx.playSfx('trap', { volume: 0.55 });
      ctx.spawnSpark(MULDOON_SPOT.x, MULDOON_SPOT.y + 20, 0xffd166, 10);
    }
    if (ctx.character === 'malcolm' && index === 2) {
      ctx.spawnRing(MALCOLM_SPOT.x, MALCOLM_SPOT.y, 0x9fd6ff, 110, 0.6);
      ctx.playSfx('skill_malcolm', { volume: 0.45 });
    }
    if (ctx.character === 'grant' && index === 2) {
      ctx.playSfx('pickup', { volume: 0.45 });
    }
    if (ctx.character === 'sattler' && index === 2) {
      ctx.playSfx('skill_sattler', { volume: 0.45 });
    }
  },
};
