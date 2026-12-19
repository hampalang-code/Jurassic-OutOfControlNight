import { RADIO } from '../../content';
import type { CharacterId, Vec2 } from '../types';
import type { MapDef, PropPlacement } from '../world-types';
import type { ChapterDef } from './types';
import type { GameSession } from '../session';

const P = (key: string, x: number, y: number, extra: Partial<PropPlacement> = {}): PropPlacement => ({ key, x, y, ...extra });
const O = (x: number, y: number, w: number, h: number, tag?: string) => ({ x, y, w, h, tag });

const PADDOCK_ENTRY: Vec2 = { x: 1830, y: 760 };
const SHED: Vec2 = { x: 2280, y: 1090 };
const LURE_NODE_POS = { x: 1960, y: 660 };
const TRIKE_POS = { x: 1300, y: 1040 };
const SHED_LOCKER = { x: 2160, y: 1100 };
const SHED_GEAR = { x: 2370, y: 1060 };
const BREAKERS = [
  { id: 'ch1-breaker-1', x: 2200, y: 1010, label: 'A' },
  { id: 'ch1-breaker-2', x: 2250, y: 1000, label: 'B' },
  { id: 'ch1-breaker-3', x: 2300, y: 1010, label: 'C' },
];

export const CHAPTER_1_MAP: MapDef = {
  id: 'ch1-jungle',
  theme: 'jungle',
  title: '围栏之外',
  width: 2600,
  height: 1500,
  margin: 40,
  rain: 0.85,
  obstacles: [
    // dense forest border
    O(130, 1300, 180, 220, 'forest'),
    O(360, 1390, 220, 150, 'forest'),
    O(720, 1380, 260, 160, 'forest'),
    O(1180, 1380, 280, 150, 'forest'),
    O(1640, 1380, 280, 160, 'forest'),
    O(2120, 1380, 320, 180, 'forest'),
    O(2480, 1280, 180, 260, 'forest'),
    O(2530, 900, 140, 260, 'forest'),
    O(2520, 520, 160, 260, 'forest'),
    O(2440, 170, 280, 200, 'forest'),
    O(2020, 150, 300, 160, 'forest'),
    O(1580, 150, 260, 150, 'forest'),
    O(1100, 160, 240, 140, 'forest'),
    O(650, 150, 260, 150, 'forest'),
    O(260, 180, 220, 160, 'forest'),
    // lake path flanks
    O(430, 800, 140, 110, 'forest'),
    O(800, 690, 130, 110, 'forest'),
    O(750, 900, 120, 100, 'forest'),
    // stampede corridor flanks
    O(880, 560, 140, 110, 'forest'),
    O(1210, 570, 140, 110, 'forest'),
    // triceratops clearing flanks
    O(1240, 900, 170, 110, 'forest'),
    O(1540, 1090, 200, 120, 'forest'),
    O(980, 1110, 160, 110, 'forest'),
    // paddock / maintenance
    O(1510, 390, 100, 80, 'rocks'),
    O(1700, 900, 140, 130, 'forest'),
    O(1880, 560, 150, 130, 'forest'),
    O(2050, 720, 130, 110, 'forest'),
    O(2130, 830, 110, 100, 'rocks'),
    O(1930, 1170, 150, 120, 'forest'),
    O(2410, 920, 160, 150, 'forest'),
    O(1870, 1120, 90, 80, 'rocks'),
  ],
  hideZones: [
    { x: 960, y: 470, w: 130, h: 86, kind: 'grass', alpha: 0.72 },
    { x: 1680, y: 730, w: 150, h: 90, kind: 'grass', alpha: 0.72 },
    { x: 1960, y: 870, w: 160, h: 90, kind: 'grass', alpha: 0.72 },
    { x: 2110, y: 970, w: 140, h: 86, kind: 'grass', alpha: 0.72 },
  ],
  props: [
    // start clearing
    P('jeep_wreck', 260, 480, { height: 150, flip: true }),
    P('lamp_post', 420, 590, { glow: true }),
    P('paddock_sign', 470, 360, { height: 106 }),
    P('palm', 180, 420, { height: 260 }),
    P('tree_large', 200, 620, { height: 310 }),
    P('fern', 480, 250),
    P('fern', 660, 300),
    P('bush', 590, 230),
    P('grass_tuft', 400, 450),
    P('rock_small', 560, 470),
    // forest border clusters
    P('tree_large', 130, 1300, { height: 360 }),
    P('tree_large', 300, 1400, { height: 380 }),
    P('palm', 360, 1360, { height: 300 }),
    P('tree_large', 720, 1380, { height: 370 }),
    P('tree_large', 900, 1420, { height: 380 }),
    P('tree_large', 1180, 1380, { height: 370 }),
    P('palm', 1320, 1420, { height: 300 }),
    P('tree_large', 1640, 1380, { height: 380 }),
    P('tree_large', 1840, 1420, { height: 360 }),
    P('tree_large', 2120, 1380, { height: 390 }),
    P('palm', 2260, 1420, { height: 310 }),
    P('tree_large', 2480, 1280, { height: 380 }),
    P('tree_large', 2540, 1060, { height: 360 }),
    P('tree_large', 2530, 870, { height: 350 }),
    P('palm', 2550, 700, { height: 320 }),
    P('tree_large', 2520, 520, { height: 380 }),
    P('tree_large', 2480, 240, { height: 360 }),
    P('tree_large', 2440, 140, { height: 380 }),
    P('tree_large', 2180, 150, { height: 380 }),
    P('palm', 2040, 120, { height: 300 }),
    P('tree_large', 1860, 160, { height: 360 }),
    P('tree_large', 1580, 150, { height: 370 }),
    P('tree_large', 1400, 130, { height: 380 }),
    P('palm', 1220, 120, { height: 300 }),
    P('tree_large', 1040, 160, { height: 360 }),
    P('tree_large', 830, 130, { height: 380 }),
    P('tree_large', 650, 150, { height: 370 }),
    P('tree_large', 480, 140, { height: 360 }),
    P('palm', 330, 130, { height: 300 }),
    P('tree_large', 260, 180, { height: 380 }),
    // lake / brachiosaurus clearing
    P('tree_large', 430, 820, { height: 330 }),
    P('fern', 470, 880),
    P('fern', 540, 920),
    P('grass_tuft', 640, 880),
    P('rock_large', 800, 710, { height: 110 }),
    P('fern', 820, 760),
    P('tree_large', 800, 690, { height: 330 }),
    P('tree_large', 760, 920, { height: 300 }),
    P('bush', 700, 800),
    P('bush', 820, 1010),
    P('palm', 460, 1020, { height: 280 }),
    P('fern', 880, 1080),
    P('log', 720, 1150, { height: 74 }),
    // side path archive + ferns
    P('fern', 690, 560),
    P('bush', 760, 610),
    P('tree_large', 870, 560, { height: 320 }),
    P('rock_large', 930, 520, { height: 100 }),
    P('tree_large', 1210, 570, { height: 330 }),
    P('fern', 1140, 620),
    P('bush', 1280, 500),
    P('rock_small', 1080, 540),
    // stampede crossing
    P('log', 960, 400, { height: 76 }),
    P('rock_small', 1100, 330, { height: 52 }),
    P('grass_tuft', 990, 470),
    P('grass_tuft', 1070, 470),
    P('bush', 1280, 640),
    P('tree_large', 1400, 560, { height: 310 }),
    // triceratops clearing
    P('tree_large', 1240, 910, { height: 320 }),
    P('tree_large', 1540, 1100, { height: 350 }),
    P('bush', 1430, 1020),
    P('fern', 1340, 1110),
    P('fern', 1200, 1050),
    P('grass_tuft', 1380, 980),
    P('rock_large', 1160, 1140, { height: 105 }),
    P('log', 1460, 1220, { height: 80 }),
    P('tree_large', 980, 1120, { height: 330 }),
    P('fern', 1040, 980),
    // dilophosaurus / mid path
    P('tree_large', 1510, 410, { height: 280 }),
    P('bush', 1630, 480),
    P('fern', 1670, 560),
    P('bush', 1710, 700),
    P('rock_large', 1680, 590, { height: 96 }),
    P('lamp_post', 1580, 500, { glow: true, height: 235 }),
    // paddock fence line
    P('fence_post', 1710, 850, { height: 104 }),
    P('fence_segment', 1800, 870, { width: 190, height: 92 }),
    P('fence_broken', 1910, 870, { width: 200, height: 96 }),
    P('fence_post', 2010, 870, { height: 104 }),
    P('fence_segment', 2110, 880, { width: 190, height: 92 }),
    P('paddock_sign', 1700, 700, { height: 110 }),
    P('tree_large', 1880, 560, { height: 330 }),
    P('tree_large', 2050, 730, { height: 320 }),
    P('rock_large', 2130, 840, { height: 110 }),
    P('fern', 1980, 680),
    P('bush', 2160, 760),
    P('lamp_post', 1990, 790, { glow: true, height: 250 }),
    P('tree_large', 1700, 900, { height: 320 }),
    P('fern', 1750, 960),
    P('rock_large', 1930, 1180, { height: 104 }),
    P('tree_large', 1930, 1170, { height: 320 }),
    // maintenance station
    P('maintenance_shed', 2280, 1150, { height: 305, glow: true, glowColor: 0xffb45a, glowScale: 250 }),
    P('breaker_box', 2200, 1020, { height: 96 }),
    P('breaker_box', 2250, 1010, { height: 96 }),
    P('breaker_box', 2300, 1020, { height: 96 }),
    P('locker', 2150, 1135, { height: 138 }),
    P('crate', 2380, 1090, { height: 70 }),
    P('barrel', 2320, 1230, { height: 78 }),
    P('generator', 2050, 1120, { height: 112, flip: true }),
    P('searchlight', 2080, 1220, { height: 205, glow: true }),
    P('lamp_post', 2400, 1000, { glow: true, height: 245 }),
    P('fence_segment', 2430, 1090, { width: 190, height: 92 }),
    P('tree_large', 2410, 920, { height: 320 }),
    P('tree_large', 2120, 1380, { height: 370 }),
    P('tree_large', 2480, 1280, { height: 370 }),
    P('fern', 2360, 1300),
    P('bush', 2450, 1160),
    P('crate', 2140, 1280, { height: 66 }),
    // jungle path lamps and cover
    P('lamp_post', 820, 370, { glow: true, height: 245 }),
    P('lamp_post', 1380, 430, { glow: true, height: 245 }),
    P('lamp_post', 1760, 660, { glow: true, height: 245 }),
    P('log', 1260, 360, { height: 74 }),
    P('rock_small', 1470, 480, { height: 50 }),
    P('fern', 1350, 360),
    P('fern', 1620, 420),
    P('bush', 1820, 760),
    P('grass_tuft', 1880, 800),
    P('grass_tuft', 2020, 930),
    P('grass_tuft', 2190, 990),
    P('bush', 2240, 900),
    P('fern', 2360, 880),
  ],
  lights: [
    { x: 660, y: 1040, color: 0x7fb7c9, size: 460, opacity: 0.22, flicker: 0.04, layer: 'ground' },
    { x: 2280, y: 1100, color: 0xffb45a, size: 520, opacity: 0.35, flicker: 0.1, layer: 'ground' },
    { x: 2080, y: 1200, color: 0xffc06a, size: 360, opacity: 0.3, flicker: 0.16, layer: 'ground' },
  ],
};

function spawnTrike(ctx: GameSession): void {
  ctx.spawnEnemy({ kind: 'triceratops', x: TRIKE_POS.x, y: TRIKE_POS.y + 8, ai: 'ambient', faceX: -1, name: '三角龙' });
}

function spawnBrachio(ctx: GameSession): void {
  ctx.spawnEnemy({ kind: 'brachiosaurus', x: 650, y: 1050, ai: 'ambient', faceX: -1, name: '腕龙' });
}

function updateStampede(ctx: GameSession, dt: number): void {
  if (!ctx.flags.stampede && ctx.player.x > 860 && ctx.player.x < 1280 && ctx.player.y > 220 && ctx.player.y < 720) {
    ctx.flags.stampede = true;
    ctx.flags.stampedeT = ctx.sessionTime;
    ctx.queueRadio('ch1_stampede');
    ctx.playSfx('stampede');
    ctx.shakeCamera(5, 0.4);
    const herd = ctx.enemies.filter((e) => e.kind === 'gallimimus');
    for (const e of herd) ctx.removeEnemy(e);
    for (let i = 0; i < 5; i += 1) {
      ctx.spawnEnemy({
        kind: 'gallimimus',
        x: 1020 + (i % 2 === 0 ? -26 : 26),
        y: 900 + i * 46,
        ai: 'scripted',
        faceX: -1,
        custom: { stampede: true, hit: false, speed: 430 + i * 8 },
      });
    }
  }
  for (const e of [...ctx.enemies]) {
    if (e.kind !== 'gallimimus' || !e.alive) continue;
    const speed = Number(e.custom.speed ?? 430);
    e.y -= speed * dt;
    e.x += Math.sin(ctx.sessionTime * 4 + e.id) * 18 * dt;
    e.faceX = -1;
    e.state = 'scripted';
    if (!e.custom.hit && Math.hypot(ctx.player.x - e.x, ctx.player.y - e.y) < 48) {
      e.custom.hit = true;
      ctx.damagePlayer(12, { source: 'gallimimus' });
    }
    if (e.y < 60) {
      ctx.removeEnemy(e);
    }
  }
}

function updateWarnings(ctx: GameSession): void {
  const dilo = ctx.enemies.find((e) => e.kind === 'dilophosaurus' && e.alive);
  if (!ctx.flags.diloWarned && dilo && Math.hypot(dilo.x - ctx.player.x, dilo.y - ctx.player.y) < 430) {
    ctx.flags.diloWarned = true;
    ctx.queueRadio('ch1_dilophosaurus');
  }
  if (ctx.character === 'sattler' && !ctx.flags.trikeWarned && Math.hypot(ctx.player.x - TRIKE_POS.x, ctx.player.y - TRIKE_POS.y) < 310) {
    ctx.flags.trikeWarned = true;
    ctx.queueRadio('ch1_triceratops');
  }
  if (ctx.character === 'grant' && !ctx.flags.tracksWarned && ctx.run.personalNodes[0] === false && ctx.phaseIndex >= 1 && Math.hypot(ctx.player.x - LURE_NODE_POS.x, ctx.player.y - LURE_NODE_POS.y) < 310) {
    ctx.flags.tracksWarned = true;
    ctx.queueRadio('ch1_tracks');
  }
}

const PHASE_JUNGLE = {
  id: 'jungle',
  label: '雨林入口',
  objective: '穿过雨林，前往围栏区',
  objectiveDetail: '沿主路向东；留意似鸡龙群、双脊龙与围栏区入口。',
  respawn: { x: 340, y: 330 },
  target: PADDOCK_ENTRY,
  music: 'jungle' as const,
  rain: 0.85,
  enter: async (ctx: GameSession) => {
    ctx.flags.stampede = false;
    ctx.flags.stampedeT = 0;
    ctx.flags.diloWarned = false;
    ctx.flags.trikeWarned = false;
    ctx.flags.tracksWarned = false;
    spawnBrachio(ctx);
    spawnTrike(ctx);
    ctx.spawnEnemy({
      kind: 'dilophosaurus',
      x: 1640,
      y: 620,
      ai: 'stalker',
      patrol: [
        { x: 1640, y: 620 },
        { x: 1690, y: 555 },
        { x: 1580, y: 560 },
      ],
      name: '双脊龙',
    });
    if (ctx.shouldPlayIntro) {
      ctx.setCameraFocus(690, 1040, 0, 690);
      const lines = [
        ...(RADIO.ch1_intro ?? []),
        ...(RADIO[`char_intro_${ctx.character}`] ?? []),
      ];
      await ctx.talk(lines, { variant: 'cutscene' });
      if (ctx.isPlaying() === false) {
        // enterPhase will enable the simulation once we return.
      }
      ctx.clearCameraFocus();
      ctx.snapCameraToPlayer();
      ctx.queueRadio('ch1_brachiosaurus');
    }
    ctx.setObjective('穿过雨林，前往围栏区', '沿主路向东；留意似鸡龙群、双脊龙与围栏区入口。', PADDOCK_ENTRY);
  },
  update: (ctx: GameSession, dt: number) => {
    updateStampede(ctx, dt);
    updateWarnings(ctx);
    if (Math.hypot(ctx.player.x - PADDOCK_ENTRY.x, ctx.player.y - PADDOCK_ENTRY.y) < 110) {
      ctx.advancePhase();
    }
  },
};

const PHASE_PADDOCK = {
  id: 'paddock',
  label: '围栏区',
  objective: '甩开霸王龙，冲进维护站',
  objectiveDetail: '它无法被击退——借助掩体、草丛与闪避，冲向维护站。',
  respawn: { x: 1800, y: 720 },
  target: SHED,
  music: 'chase' as const,
  rain: 0.95,
  enter: (ctx: GameSession) => {
    ctx.flags.trexPower = false;
    ctx.flags.trexGone = false;
    spawnTrike(ctx);
    const trex = ctx.spawnEnemy({
      kind: 'trex',
      x: 2070,
      y: 1000,
      ai: 'trex',
      aggro: true,
      invulnerable: true,
      faceX: -1,
      name: '霸王龙',
    });
    ctx.flags.trexId = trex.id;
    ctx.setObjective('甩开霸王龙，冲进维护站', '它无法被击退——借助掩体、草丛与闪避，冲向维护站。', SHED);
    ctx.setMusic('chase');
    ctx.setRain(0.95);
    ctx.flashScreen(0xcfe8ff, 0.3, 0.2);
    ctx.playSfx('roar_trex', { volume: 0.9 });
    ctx.shakeCamera(10, 0.6);
    if (ctx.shouldPlayIntro || ctx.justRespawned) {
      ctx.queueRadio('ch1_trex');
    }
  },
  update: (ctx: GameSession, _dt: number) => {
    updateWarnings(ctx);
    if (Math.hypot(ctx.player.x - SHED.x, ctx.player.y - SHED.y) < 150) {
      ctx.advancePhase();
    }
  },
};

const PHASE_SHED = {
  id: 'shed',
  label: '维护站',
  objective: '合上三路应急电闸，重启围栏供电',
  objectiveDetail: '维护站里还有未完成的专属目标与档案。',
  respawn: { x: 2260, y: 1080 },
  target: { x: 2250, y: 1000 },
  music: 'interior' as const,
  rain: 0.55,
  enter: (ctx: GameSession) => {
    ctx.flags.powerOn = false;
    ctx.flags.powerAt = 0;
    ctx.flags.trexGone = false;
    ctx.flags.breakers = '000';
    spawnTrike(ctx);
    const trex = ctx.spawnEnemy({
      kind: 'trex',
      x: 2020,
      y: 1050,
      ai: 'ambient',
      faceX: 1,
      name: '霸王龙',
    });
    ctx.flags.trexId = trex.id;
    ctx.setObjective('合上三路应急电闸，重启围栏供电', '维护站里还有未完成的专属目标与档案。', { x: 2250, y: 1000 });
    ctx.setMusic('interior');
    ctx.setRain(0.55);
    ctx.queueRadio('ch1_shed');
    for (const breaker of BREAKERS) {
      ctx.addInteractable({
        id: breaker.id,
        x: breaker.x,
        y: breaker.y,
        prompt: `合上应急电闸 ${breaker.label}`,
        disabledPrompt: '电闸已合上',
        radius: 82,
        kind: 'main',
        marker: 'interact',
        markerSize: 30,
        enabled: () => (ctx.flags.breakers as string)[BREAKERS.indexOf(breaker)] !== '1',
        onInteract: () => {
          let state = (ctx.flags.breakers as string).split('');
          if (state[BREAKERS.indexOf(breaker)] === '1') return;
          state[BREAKERS.indexOf(breaker)] = '1';
          ctx.flags.breakers = state.join('');
          ctx.playSfx('zap', { volume: 0.55 });
          ctx.spawnSpark(breaker.x, breaker.y + 20, 0xffe3a3, 7);
          ctx.updateInteractable(breaker.id, {
            prompt: `应急电闸 ${breaker.label}（已合上）`,
            enabled: () => false,
          });
          if (!state.includes('0')) {
            ctx.flags.powerOn = true;
            ctx.flags.powerAt = ctx.sessionTime;
            ctx.updateInteractable('ch1-breaker-1', { enabled: () => false });
            ctx.updateInteractable('ch1-breaker-2', { enabled: () => false });
            ctx.updateInteractable('ch1-breaker-3', { enabled: () => false });
            ctx.playSfx('zap', { volume: 0.8 });
            ctx.flashScreen(0xa9e8ff, 0.45, 0.3);
            ctx.shakeCamera(12, 0.7);
            const trexEntity = ctx.enemies.find((e) => e.id === (ctx.flags.trexId as number));
            if (trexEntity) {
              ctx.spawnSpark(trexEntity.x, trexEntity.y + 120, 0xfff0c2, 18);
              ctx.playSfx('roar_trex', { volume: 0.85, rate: 0.92 });
            }
            ctx.queueRadio('ch1_power');
            ctx.setMusic('jungle');
            ctx.playSfx('thunder', { volume: 0.55 });
            ctx.setObjective('电栅栏已逼退霸王龙——拿齐档案与专属目标，随后前往游客中心', '还有几秒钟：维护站里有档案与专属节点，完成后章节自动结束。', { x: 2280, y: 1090 });
            ctx.toast('电栅栏已逼退霸王龙——还有一点时间，拿齐维护站里的档案与专属目标', 'success');
          } else {
            ctx.setObjective('合上三路应急电闸，重启围栏供电', `已合上 ${state.filter((c) => c === '1').length} / 3 路电闸。`, { x: 2250, y: 1000 });
          }
        },
      });
    }
  },
  update: (ctx: GameSession, dt: number) => {
    if (!ctx.flags.powerOn) return;
    const powerAt = Number(ctx.flags.powerAt || 0);
    const trex = ctx.enemies.find((e) => e.kind === 'trex' && e.alive);
    if (trex) {
      trex.x -= 170 * dt;
      trex.faceX = -1;
      trex.view.setAlpha(Math.max(0, 0.9 - (ctx.sessionTime - powerAt) * 0.34));
      if (ctx.sessionTime - powerAt > 1.3) {
        ctx.removeEnemy(trex);
        ctx.flags.trexGone = true;
      }
    }
    if (ctx.sessionTime - powerAt > 5.0 && ctx.isPlaying()) {
      ctx.finishChapter('ch1_outro');
    }
  },
};

export const CHAPTER_1: ChapterDef = {
  id: 1,
  map: CHAPTER_1_MAP,
  phases: [PHASE_JUNGLE, PHASE_PADDOCK, PHASE_SHED],
  archives: [
    { id: 'ch1-2', x: 700, y: 560 },
    { id: 'ch1-1', x: 2160, y: 1210 },
    { id: 'ch1-3', x: 2350, y: 1170 },
  ],
  personalNodes: {
    grant: { kind: 'interact', x: LURE_NODE_POS.x, y: LURE_NODE_POS.y, prompt: '查看孩子留下的踪迹', radius: 88 },
    sattler: { kind: 'interact', x: TRIKE_POS.x, y: TRIKE_POS.y - 25, prompt: '安抚生病的三角龙', radius: 92 },
    malcolm: { kind: 'interact', x: SHED_LOCKER.x, y: SHED_LOCKER.y, prompt: '取回笔记与记录仪', radius: 88 },
    muldoon: { kind: 'interact', x: SHED_GEAR.x, y: SHED_GEAR.y, prompt: '取回猎场看守装备与日志', radius: 88 },
  },
  medkits: [
    { x: 760, y: 380 },
    { x: 1430, y: 470 },
    { x: 1780, y: 665 },
    { x: 2340, y: 1250 },
  ],
  baseMusic: 'jungle',
  outroKey: 'ch1_outro',
};

export const CHAPTER_1_META: { character: CharacterId; note: string }[] = [];
