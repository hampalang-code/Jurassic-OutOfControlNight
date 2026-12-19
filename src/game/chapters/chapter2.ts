import { RADIO } from '../../content';
import type { MapDef, PropPlacement } from '../world-types';
import type { ChapterDef, PhaseDef } from './types';
import type { GameSession } from '../session';

const P = (key: string, x: number, y: number, extra: Partial<PropPlacement> = {}): PropPlacement => ({ key, x, y, ...extra });
const O = (x: number, y: number, w: number, h: number, tag?: string) => ({ x, y, w, h, tag });

const KITCHEN_ENTRY = { x: 900, y: 380 };
const CONTROL_ENTRY = { x: 1770, y: 900 };
const CONTROL_BREAKERS = [
  { id: 'ch2-breaker-1', x: 1830, y: 960, n: 1 },
  { id: 'ch2-breaker-2', x: 1905, y: 940, n: 2 },
  { id: 'ch2-breaker-3', x: 1980, y: 960, n: 3 },
];
const EXIT_POS = { x: 2160, y: 900 };
const KITCHEN_ENTER_ZONE = { x: 900, y: 400 };

export const CHAPTER_2_MAP: MapDef = {
  id: 'ch2-visitor-center',
  theme: 'visitor',
  title: '厨房里的猎手',
  width: 2300,
  height: 1400,
  margin: 40,
  interior: true,
  rain: 0.12,
  obstacles: [
    // top wall border
    O(200, 1385, 360, 70, 'wall'),
    O(560, 1385, 340, 70, 'wall'),
    O(940, 1385, 340, 70, 'wall'),
    O(1300, 1385, 340, 70, 'wall'),
    O(1660, 1385, 340, 70, 'wall'),
    O(2020, 1385, 360, 70, 'wall'),
    // medical room partition (gap at x 440–620)
    O(250, 770, 380, 34, 'wall'),
    O(675, 770, 110, 34, 'wall'),
    // closed storage block north of kitchen
    O(1400, 1050, 360, 290, 'storage'),
    O(1400, 1280, 360, 100, 'storage'),
    // lobby furniture
    O(430, 555, 270, 64, 'furniture'),
    O(700, 590, 170, 60, 'furniture'),
    O(650, 380, 120, 64, 'furniture'),
    // medical room furniture
    O(300, 1075, 175, 66, 'furniture'),
    O(170, 1205, 80, 60, 'furniture'),
    O(610, 1205, 120, 54, 'furniture'),
    // security room
    O(900, 1150, 110, 60, 'furniture'),
    O(1130, 1080, 100, 60, 'furniture'),
    O(1020, 1210, 190, 60, 'furniture'),
    // kitchen
    O(1240, 660, 380, 56, 'furniture'),
    O(1180, 435, 250, 76, 'furniture'),
    O(1020, 210, 140, 74, 'furniture'),
    O(1500, 640, 100, 80, 'furniture'),
    O(1530, 190, 110, 54, 'furniture'),
    O(960, 560, 58, 48, 'furniture'),
    // control room
    O(1950, 1120, 280, 62, 'furniture'),
    O(1770, 1200, 100, 60, 'furniture'),
    O(2160, 1140, 100, 60, 'furniture'),
  ],
  hideZones: [
    { x: 1240, y: 535, w: 280, h: 76, kind: 'shadow', alpha: 0.5 },
    { x: 980, y: 350, w: 90, h: 84, kind: 'shadow', alpha: 0.48 },
    { x: 1600, y: 650, w: 120, h: 110, kind: 'shadow', alpha: 0.5 },
    { x: 1000, y: 820, w: 160, h: 80, kind: 'shadow', alpha: 0.48 },
    { x: 1000, y: 1000, w: 200, h: 80, kind: 'shadow', alpha: 0.46 },
    { x: 1840, y: 1070, w: 170, h: 80, kind: 'shadow', alpha: 0.46 },
  ],
  props: [
    // outer top walls
    P('wall_panel', 200, 1352, { width: 360, height: 152 }),
    P('wall_panel', 560, 1352, { width: 340, height: 152 }),
    P('wall_panel', 940, 1352, { width: 340, height: 152 }),
    P('wall_panel', 1300, 1352, { width: 340, height: 152 }),
    P('wall_panel', 1660, 1352, { width: 340, height: 152 }),
    P('wall_panel', 2020, 1352, { width: 360, height: 152 }),
    // partition
    P('wall_panel', 250, 800, { width: 380, height: 150 }),
    P('wall_panel', 675, 800, { width: 110, height: 150 }),
    P('rug', 530, 760, { width: 160, height: 24, layer: 'ground' }),
    // lobby
    P('rug', 430, 330, { width: 280, height: 26, layer: 'ground' }),
    P('reception_desk', 430, 600, { width: 280, height: 108 }),
    P('sofa', 700, 620, { width: 175, height: 88 }),
    P('table_round', 650, 410, { width: 140, height: 86 }),
    P('chair', 590, 370, { height: 62 }),
    P('chair', 720, 430, { height: 62, flip: true }),
    P('plant_indoor', 180, 680, { height: 122 }),
    P('plant_indoor', 780, 300, { height: 116 }),
    P('floor_lamp', 800, 640, { height: 138, glow: true }),
    P('floor_lamp', 170, 260, { height: 132, glow: true }),
    P('plant_indoor', 360, 215, { height: 112 }),
    // medical room
    P('medical_cot', 300, 1080, { width: 180, height: 90 }),
    P('medical_cabinet', 170, 1220, { height: 124 }),
    P('shelf', 610, 1225, { width: 120, height: 130 }),
    P('plant_indoor', 660, 900, { height: 112 }),
    P('floor_lamp', 630, 1020, { height: 134, glow: true }),
    P('chair', 460, 1100, { height: 60 }),
    P('rug', 360, 970, { width: 220, height: 24, layer: 'ground' }),
    // security room
    P('locker', 900, 1180, { width: 110, height: 140 }),
    P('server_rack', 1130, 1110, { width: 100, height: 152 }),
    P('console', 1020, 1240, { width: 200, height: 102 }),
    P('crate', 830, 980, { height: 66 }),
    P('terminal', 1160, 960, { height: 100 }),
    P('floor_lamp', 880, 940, { height: 130, glow: true }),
    // closed storage block
    P('wall_panel', 1400, 1140, { width: 360, height: 170 }),
    P('shelf', 1300, 1090, { width: 130, height: 140 }),
    P('server_rack', 1500, 1060, { width: 110, height: 152 }),
    P('crate', 1400, 980, { height: 70 }),
    P('crate', 1320, 1230, { height: 64 }),
    P('plant_indoor', 1520, 1240, { height: 112 }),
    P('rug', 1400, 930, { width: 260, height: 20, layer: 'ground' }),
    // kitchen
    P('counter_steel', 1240, 690, { width: 400, height: 96 }),
    P('kitchen_island', 1180, 460, { width: 250, height: 100 }),
    P('stove', 1020, 235, { width: 140, height: 102 }),
    P('fridge', 1500, 675, { width: 104, height: 154 }),
    P('shelf', 1530, 205, { width: 115, height: 132 }),
    P('pantry_door', 1518, 405, { height: 138 }),
    P('crate', 960, 575, { height: 64 }),
    P('floor_lamp', 1460, 520, { height: 130, glow: true }),
    P('terminal', 995, 620, { height: 92 }),
    // corridor
    P('plant_indoor', 1600, 560, { height: 108 }),
    P('floor_lamp', 1640, 740, { height: 134, glow: true }),
    P('crate', 1700, 800, { height: 66 }),
    P('shelf', 1690, 580, { width: 100, height: 128 }),
    // control room
    P('console', 1950, 1160, { width: 300, height: 104 }),
    P('breaker_panel', 1830, 995, { height: 118 }),
    P('breaker_panel', 1905, 975, { height: 118 }),
    P('breaker_panel', 1980, 995, { height: 118 }),
    P('terminal', 2090, 1120, { height: 102 }),
    P('server_rack', 2170, 1180, { width: 100, height: 152 }),
    P('server_rack', 1770, 1220, { width: 100, height: 152 }),
    P('crate', 2070, 820, { height: 66 }),
    P('floor_lamp', 2140, 980, { height: 134, glow: true }),
    P('rug', 1950, 990, { width: 300, height: 26, layer: 'ground' }),
    P('door_wood', 2200, 920, { height: 140 }),
    P('plant_indoor', 1740, 850, { height: 106 }),
  ],
  lights: [
    { x: 430, y: 470, color: 0xffc477, size: 460, opacity: 0.3, flicker: 0.08, layer: 'ground' },
    { x: 1200, y: 500, color: 0xffb35a, size: 440, opacity: 0.24, flicker: 0.12, layer: 'ground' },
    { x: 1950, y: 1000, color: 0xff8a4c, size: 480, opacity: 0.26, flicker: 0.14, layer: 'ground' },
    { x: 300, y: 1030, color: 0xffc477, size: 360, opacity: 0.26, flicker: 0.06, layer: 'ground' },
    { x: 2160, y: 900, color: 0xff5a3c, size: 280, opacity: 0.22, flicker: 0.2, layer: 'ground' },
  ],
};

function spawnGuard(ctx: GameSession): void {
  ctx.spawnNpc('guard', 300, 1012, 1);
}

function spawnKids(ctx: GameSession): void {
  ctx.spawnNpc('tim', 1492, 455, 1);
  ctx.spawnNpc('lex', 1516, 480, 1);
}

function addSecurityTerminal(ctx: GameSession): void {
  ctx.addInteractable({
    id: 'ch2-security',
    x: 1010,
    y: 1148,
    prompt: '查看安保终端',
    radius: 88,
    kind: 'lore',
    marker: 'interact',
    markerSize: 28,
    onInteract: () => {
      ctx.playSfx('ui_click');
      ctx.queueRadio('ch2_security');
      ctx.toast('安保终端：奈德里的门禁记录与最后一次刷卡时间已记录。');
    },
  });
}

function addPantryLore(ctx: GameSession): void {
  if (ctx.character === 'grant') return;
  if (ctx.flags.pantryRead) return;
  ctx.addInteractable({
    id: 'ch2-pantry',
    x: 1465,
    y: 395,
    prompt: '查看储藏室',
    radius: 84,
    kind: 'lore',
    marker: 'interact',
    markerSize: 28,
    onInteract: () => {
      ctx.flags.pantryRead = true;
      ctx.queueRadio('ch2_pantry_empty');
      ctx.removeInteractable('ch2-pantry');
    },
  });
}

function spawnKitchenRaptors(ctx: GameSession): void {
  ctx.spawnEnemy({
    kind: 'raptor',
    x: 1000,
    y: 480,
    ai: 'stalker',
    patrol: [
      { x: 1000, y: 480 },
      { x: 1120, y: 320 },
      { x: 1360, y: 260 },
      { x: 1460, y: 500 },
    ],
    name: '迅猛龙',
  });
  ctx.spawnEnemy({
    kind: 'raptor',
    x: 1380,
    y: 560,
    ai: 'stalker',
    patrol: [
      { x: 1380, y: 560 },
      { x: 1080, y: 580 },
      { x: 980, y: 350 },
      { x: 1280, y: 560 },
    ],
    name: '迅猛龙',
  });
}

function triggerAlarm(ctx: GameSession): void {
  if (ctx.flags.controlOn) return;
  ctx.flags.controlOn = true;
  ctx.playSfx('alarm', { volume: 0.8 });
  ctx.playSfx('zap', { volume: 0.6 });
  ctx.flashScreen(0xe24a32, 0.4, 0.35);
  ctx.shakeCamera(10, 0.6);
  ctx.queueRadio('ch2_alarm');
  ctx.setMusic('chase');
  ctx.setRain(0.2);
  ctx.setObjective('警报已触发——从东侧应急门撤离', '迅猛龙正在逼近；冲向控制室东侧的应急门。', EXIT_POS);
  ctx.updateInteractable('ch2-terminal', { prompt: '主系统已重启', enabled: () => false });
  // Raptors converge from the corridor.
  ctx.spawnEnemy({ kind: 'raptor', x: 1640, y: 760, ai: 'stalker', aggro: true, name: '迅猛龙' });
  ctx.spawnEnemy({ kind: 'raptor', x: 1680, y: 900, ai: 'stalker', aggro: true, name: '迅猛龙' });
  ctx.toast('主系统重启完成，但警报惊动了迅猛龙！', 'danger');
}

function setupControlRoom(ctx: GameSession): void {
  ctx.flags.breakerNext = 0;
  ctx.flags.controlOn = false;
  for (const b of CONTROL_BREAKERS) {
    const index = b.n - 1;
    ctx.addInteractable({
      id: b.id,
      x: b.x,
      y: b.y,
      prompt: `合上 ${b.n} 号电闸`,
      disabledPrompt: '按序合闸：1 → 2 → 3',
      radius: 80,
      kind: 'main',
      marker: 'interact',
      markerSize: 28,
      enabled: () => (ctx.flags.breakerNext as number) === index,
      onInteract: () => {
        if ((ctx.flags.breakerNext as number) !== index) return;
        ctx.flags.breakerNext = index + 1;
        ctx.playSfx('zap', { volume: 0.55 });
        ctx.spawnSpark(b.x, b.y + 18, 0xffe3a3, 7);
        ctx.updateInteractable(b.id, { prompt: `${b.n} 号电闸（已合上）`, enabled: () => false });
        if (ctx.flags.breakerNext === 3) {
          ctx.toast('三路电闸已合上：启动主终端', 'success');
          ctx.playSfx('checkpoint');
        }
      },
    });
  }
  ctx.addInteractable({
    id: 'ch2-terminal',
    x: 1950,
    y: 1050,
    prompt: '启动主系统',
    disabledPrompt: '按序合上三路电闸（1 → 2 → 3）',
    radius: 92,
    kind: 'main',
    marker: 'objective',
    markerSize: 38,
    enabled: () => ctx.flags.breakerNext === 3 && !ctx.flags.controlOn,
    onInteract: () => triggerAlarm(ctx),
  });
  ctx.addInteractable({
    id: 'ch2-exit',
    x: EXIT_POS.x,
    y: EXIT_POS.y,
    prompt: '冲出应急门',
    disabledPrompt: '警报尚未触发：先重启主系统',
    radius: 96,
    kind: 'main',
    marker: 'interact',
    markerSize: 34,
    enabled: () => Boolean(ctx.flags.controlOn),
    onInteract: () => ctx.finishChapter('ch2_outro'),
  });
}

const PHASE_LOBBY: PhaseDef = {
  id: 'lobby',
  label: '游客中心大厅',
  objective: '进入游客中心，穿过厨房前往控制室',
  objectiveDetail: '可先探索大厅与医疗室；厨房里有动静。',
  respawn: { x: 260, y: 240 },
  target: { x: KITCHEN_ENTRY.x + 40, y: KITCHEN_ENTRY.y },
  music: 'interior',
  rain: 0.12,
  enter: async (ctx) => {
    ctx.flags.pantryRead = false;
    ctx.flags.kidsRescued = false;
    spawnGuard(ctx);
    addSecurityTerminal(ctx);
    ctx.setObjective('进入游客中心，穿过厨房前往控制室', '可先探索大厅与医疗室；厨房里有动静。', { x: KITCHEN_ENTER_ZONE.x + 50, y: KITCHEN_ENTER_ZONE.y });
    ctx.setMusic('interior');
    ctx.setRain(0.12);
    if (ctx.shouldPlayIntro) {
      ctx.setCameraFocus(1000, 420, 0, 610);
      await ctx.talk('ch2_intro', { variant: 'cutscene' });
      ctx.clearCameraFocus();
      ctx.snapCameraToPlayer();
    }
  },
  update: (ctx) => {
    if (ctx.player.x > 880 && ctx.player.x < 1600 && ctx.player.y < 740) {
      ctx.advancePhase();
    }
  },
};

const PHASE_KITCHEN: PhaseDef = {
  id: 'kitchen',
  label: '厨房',
  objective: '穿过厨房，进入控制室',
  objectiveDetail: '借助操作台与阴影隐蔽；迅猛龙在厨房巡逻，别让它们包抄你。',
  respawn: { x: KITCHEN_ENTRY.x, y: KITCHEN_ENTRY.y },
  target: { x: 1760, y: 900 },
  music: 'interior',
  rain: 0.15,
  enter: (ctx) => {
    ctx.flags.pantryRead = false;
    spawnGuard(ctx);
    addSecurityTerminal(ctx);
    addPantryLore(ctx);
    if (ctx.character === 'grant' && ctx.run.personalNodes[1]) {
      spawnKids(ctx);
    }
    spawnKitchenRaptors(ctx);
    ctx.setObjective('穿过厨房，进入控制室', '借助操作台与阴影隐蔽；迅猛龙在厨房巡逻，别让它们包抄你。', { x: 1760, y: 900 });
    ctx.setMusic('interior');
    ctx.setRain(0.15);
    ctx.queueRadio('ch2_kitchen');
    if (ctx.character !== 'grant') ctx.queueRadio('ch2_kids_other');
  },
  update: (ctx) => {
    if (ctx.player.x > 1715 && ctx.player.y > 815 && ctx.player.y < 1200) {
      ctx.advancePhase();
    }
  },
};

const PHASE_CONTROL: PhaseDef = {
  id: 'control',
  label: '控制室',
  objective: '按序合上三路电闸，重启主系统',
  objectiveDetail: '顺序：1 → 2 → 3；完成后启动主终端。先处理专属目标与档案。',
  respawn: { x: CONTROL_ENTRY.x, y: CONTROL_ENTRY.y },
  target: { x: 1905, y: 940 },
  music: 'interior',
  rain: 0.16,
  enter: (ctx) => {
    ctx.flags.pantryRead = false;
    ctx.flags.alarm = false;
    spawnGuard(ctx);
    addSecurityTerminal(ctx);
    addPantryLore(ctx);
    if (ctx.character === 'grant' && ctx.run.personalNodes[1]) spawnKids(ctx);
    // One raptor still prowling the kitchen behind the player.
    ctx.spawnEnemy({
      kind: 'raptor',
      x: 1400,
      y: 520,
      ai: 'stalker',
      patrol: [
        { x: 1400, y: 520 },
        { x: 1120, y: 560 },
        { x: 1000, y: 300 },
      ],
      name: '迅猛龙',
    });
    setupControlRoom(ctx);
    ctx.setObjective('按序合上三路电闸，重启主系统', '顺序：1 → 2 → 3；完成后启动主终端。先处理专属目标与档案。', { x: 1905, y: 940 });
    ctx.setMusic('interior');
    ctx.setRain(0.16);
    ctx.queueRadio('ch2_control');
  },
  update: (ctx) => {
    // Emergency exit is handled by the interactable; nothing else here.
    void ctx;
  },
};

export const CHAPTER_2: ChapterDef = {
  id: 2,
  map: CHAPTER_2_MAP,
  phases: [PHASE_LOBBY, PHASE_KITCHEN, PHASE_CONTROL],
  archives: [
    { id: 'ch2-1', x: 430, y: 470 },
    { id: 'ch2-2', x: 1010, y: 540 },
    { id: 'ch2-3', x: 2090, y: 1260 },
  ],
  personalNodes: {
    grant: { kind: 'interact', x: 1465, y: 395, prompt: '打开储藏室，救出蒂姆与莱克斯', radius: 88 },
    sattler: { kind: 'interact', x: 300, y: 985, prompt: '为伤员做应急处理', radius: 90 },
    malcolm: { kind: 'interact', x: 2090, y: 1050, prompt: '记录失序数据并预测迅猛龙路线', radius: 88 },
    muldoon: { kind: 'event' },
  },
  medkits: [
    { x: 700, y: 460 },
    { x: 1340, y: 560 },
    { x: 1680, y: 1000 },
    { x: 2100, y: 900 },
  ],
  baseMusic: 'interior',
  outroKey: 'ch2_outro',
  onPersonalNode: (ctx, index) => {
    if (index === 1) {
      if (ctx.character === 'grant') {
        ctx.flags.kidsRescued = true;
        ctx.flags.pantryRead = true;
        ctx.removeInteractable('ch2-pantry');
        spawnKids(ctx);
        ctx.queueRadio('ch2_kids');
        ctx.queueRadio('ch2_grant_kids_safe');
        ctx.playSfx('pickup', { volume: 0.5 });
      } else if (ctx.character === 'sattler') {
        ctx.queueRadio('ch2_medical');
      }
    }
    if (index === 1 && ctx.character === 'malcolm') {
      ctx.spawnRing(ctx.player.x, ctx.player.y, 0x9fd6ff, 120, 0.6);
    }
  },
};
