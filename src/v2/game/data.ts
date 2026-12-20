/**
 * v2.0 gameplay data (numbers, names, costs, loadouts). Owned by the engine/lead.
 * Narrative copy lives in src/v2/content/**; art keys follow art/contract.ts.
 */
import type {
  AmmoId, CharacterId, ConsumableId, CraftableId, Difficulty, DinoSpecies, EndingTier,
  MaterialId, ToolId, UpgradeId, WeaponId, WeaponSlotKey,
} from './types';

/* ----------------------------- characters ----------------------------- */

export interface CharacterDef {
  id: CharacterId;
  name: string;
  enName: string;
  role: string;
  tagline: string;
  skillName: string;
  skillDesc: string;
  passiveName: string;
  passiveDesc: string;
  skillCooldown: number;
  start: {
    primary1: WeaponId;
    primary2: WeaponId | null;
    tool: ToolId;
    reserve: Partial<Record<AmmoId, number>>;
  };
}

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  grant: {
    id: 'grant', name: '艾伦·格兰特', enName: 'ALAN GRANT', role: '古生物学家',
    tagline: '研究了一辈子脚印，今晚要循着脚印把孩子们带回来。',
    skillName: '足迹直觉', skillDesc: '6 秒内标记附近 900 范围内的恐龙、巢穴与足迹；冷却 18 秒。',
    passiveName: '古生物学家的眼睛', passiveDesc: '命中恐龙弱点造成 +15% 伤害。', skillCooldown: 18,
    start: { primary1: 'pistol', primary2: null, tool: 'hammer', reserve: { ammo_pistol: 36 } },
  },
  sattler: {
    id: 'sattler', name: '艾莉·萨特勒', enName: 'ELLIE SATTLER', role: '古植物学家',
    tagline: '她带的不只是急救包，还有把所有人带回去的执念。',
    skillName: '战地急救', skillDesc: '立刻回复 35 生命、止血并短暂提升移动速度；冷却 25 秒。',
    passiveName: '急救训练', passiveDesc: '医疗包效果 +10；应急针复活额外回复 10 生命。', skillCooldown: 25,
    start: { primary1: 'pistol', primary2: null, tool: 'stun', reserve: { ammo_pistol: 36 } },
  },
  malcolm: {
    id: 'malcolm', name: '伊恩·马尔科姆', enName: 'IAN MALCOLM', role: '混沌学家',
    tagline: '他说过会出事。现在他得一边记录，一边活着离开。',
    skillName: '混沌诱饵', skillDesc: '丢出诱饵，吸引 800 范围内的恐龙 6 秒；冷却 20 秒。',
    passiveName: '混沌理论', passiveDesc: '15% 概率闪避伤害；制作时有概率节省 1 份材料。', skillCooldown: 20,
    start: { primary1: 'flare', primary2: 'pistol', tool: 'hammer', reserve: { ammo_flare: 3, ammo_pistol: 30 } },
  },
  muldoon: {
    id: 'muldoon', name: '罗伯特·穆尔多', enName: 'ROBERT MULDOON', role: '猎场看守',
    tagline: '他熟悉这片猎场，也清楚猎手随时会变成猎物。',
    skillName: '猎场陷阱', skillDesc: '在脚下放置陷阱，触发时造成 60 伤害并禁锢恐龙 3 秒；冷却 20 秒。',
    passiveName: '猎场看守', passiveDesc: '对恐龙伤害 +15%；换弹时间 -15%。', skillCooldown: 20,
    start: { primary1: 'rifle', primary2: 'pistol', tool: 'hammer', reserve: { ammo_rifle: 12, ammo_pistol: 24 } },
  },
};

/* ------------------------------- weapons ------------------------------ */

export interface WeaponDef {
  id: WeaponId;
  name: string;
  enName: string;
  kind: 'ranged' | 'melee';
  icon: string;
  desc: string;
  /** Slot the weapon can occupy when picked up. */
  slot: 'primary' | 'tool';
  damage: number;
  /** Projectiles per shot (shotgun pellets). */
  pellets?: number;
  /** Spread half-angle radians. */
  spread?: number;
  range: number;
  /** Seconds between shots. */
  fireInterval: number;
  reloadTime: number;
  magSize: number;
  reserveMax: number;
  ammoId?: AmmoId;
  noise: number;
  weakMul: number;
  projectileSpeed?: number;
  /** Tranquilizer buildup per hit. */
  tranq?: number;
  /** Stun duration on hit (seconds). */
  stun?: number;
  /** Fire/burn radius for flare; area light seconds. */
  flareRadius?: number;
  flareDuration?: number;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pistol: {
    id: 'pistol', name: '9mm 手枪', enName: '9MM SIDEARM', kind: 'ranged', icon: 'weapon:pistol', slot: 'primary',
    desc: '轻便可靠，弹药常见；对大型恐龙威力有限，瞄准弱点更有效。',
    damage: 16, spread: 0.035, range: 430, fireInterval: 0.3, reloadTime: 1.35, magSize: 12, reserveMax: 72,
    ammoId: 'ammo_pistol', noise: 280, weakMul: 2.0, projectileSpeed: 1050,
  },
  shotgun: {
    id: 'shotgun', name: '泵动霰弹枪', enName: 'PUMP SHOTGUN', kind: 'ranged', icon: 'weapon:shotgun', slot: 'primary',
    desc: '近距离毁灭性火力，5 发弹丸扇形覆盖；远距离迅速衰减。',
    damage: 11, pellets: 5, spread: 0.2, range: 240, fireInterval: 0.82, reloadTime: 2.0, magSize: 5, reserveMax: 24,
    ammoId: 'ammo_shotgun', noise: 560, weakMul: 1.7, projectileSpeed: 880,
  },
  rifle: {
    id: 'rifle', name: '狩猎步枪', enName: 'HUNTING RIFLE', kind: 'ranged', icon: 'weapon:rifle', slot: 'primary',
    desc: '远距离高伤害，穿透力强；对霸王龙弱点最有效，但射速慢、枪声传得很远。',
    damage: 52, spread: 0.012, range: 760, fireInterval: 0.72, reloadTime: 2.05, magSize: 5, reserveMax: 30,
    ammoId: 'ammo_rifle', noise: 680, weakMul: 2.5, projectileSpeed: 1400,
  },
  tranq: {
    id: 'tranq', name: '麻醉枪', enName: 'TRANQ RIFLE', kind: 'ranged', icon: 'weapon:tranq', slot: 'primary',
    desc: '非致命制服：累积麻醉值使恐龙沉睡。对霸王龙效果有限，但能为你争取时间。',
    damage: 2, spread: 0.02, range: 400, fireInterval: 0.62, reloadTime: 1.8, magSize: 4, reserveMax: 16,
    ammoId: 'ammo_tranq', noise: 180, weakMul: 1.0, projectileSpeed: 900, tranq: 38,
  },
  flare: {
    id: 'flare', name: '信号枪', enName: 'FLARE GUN', kind: 'ranged', icon: 'weapon:flare', slot: 'primary',
    desc: '发射燃烧信号弹：照亮区域、吸引恐龙、灼烧目标，并可引爆燃料桶与油桶。',
    damage: 14, spread: 0.02, range: 520, fireInterval: 0.7, reloadTime: 1.9, magSize: 1, reserveMax: 8,
    ammoId: 'ammo_flare', noise: 320, weakMul: 1.2, projectileSpeed: 760, flareRadius: 150, flareDuration: 12,
  },
  stun: {
    id: 'stun', name: '电击器', enName: 'STUN BATON', kind: 'melee', icon: 'weapon:stun', slot: 'tool',
    desc: '近身电击：造成伤害、打断攻击并短暂麻痹小型恐龙；无需弹药。',
    damage: 10, range: 96, fireInterval: 0.9, reloadTime: 0, magSize: 0, reserveMax: 0,
    noise: 160, weakMul: 1.0, stun: 1.4,
  },
};

export interface ToolDef {
  id: ToolId;
  name: string;
  enName: string;
  icon: string;
  desc: string;
  damage: number;
  range: number;
  fireInterval: number;
  noise: number;
}

export const TOOLS: Record<ToolId, ToolDef> = {
  hammer: {
    id: 'hammer', name: '地质锤', enName: 'GEOLOGIST HAMMER', icon: 'tool:hammer',
    desc: '最后的手段：近战敲击，造成伤害并击退小型恐龙。', damage: 24, range: 92, fireInterval: 0.62, noise: 140,
  },
  stun: {
    id: 'stun', name: '电击器', enName: 'STUN BATON', icon: 'weapon:stun',
    desc: '近身电击：造成伤害、打断攻击并短暂麻痹小型恐龙；无需弹药。', damage: 10, range: 96, fireInterval: 0.9, noise: 160,
  },
};

export const AMMO: Record<AmmoId, { name: string; icon: string; reserveMax: number }> = {
  ammo_pistol: { name: '9mm 手枪弹', icon: 'ammo:pistol', reserveMax: 72 },
  ammo_shotgun: { name: '12 号霰弹', icon: 'ammo:shotgun', reserveMax: 24 },
  ammo_rifle: { name: '步枪弹', icon: 'ammo:rifle', reserveMax: 30 },
  ammo_tranq: { name: '麻醉镖', icon: 'ammo:tranq', reserveMax: 16 },
  ammo_flare: { name: '信号弹', icon: 'ammo:flare', reserveMax: 8 },
};

/* --------------------------- items & materials ------------------------- */

export const MATERIALS: Record<MaterialId, { name: string; icon: string; desc: string }> = {
  electronics: { name: '电子元件', icon: 'material:electronics', desc: '电路板、继电器与电池芯，用于照明、无线电和高级制作。' },
  metal: { name: '金属零件', icon: 'material:metal', desc: '螺栓、管件与铁皮，几乎所有设施升级都需要。' },
  cloth: { name: '布料', icon: 'material:cloth', desc: '帆布、绷带与衣物纤维，用于医疗用品和陷阱。' },
  chemicals: { name: '化学品', icon: 'material:chemicals', desc: '消毒剂、燃料与药剂，用于医疗和信号弹。' },
  wood: { name: '木料', icon: 'material:wood', desc: '木板与围栏残料，用于路障和路障部件。' },
};

export const CONSUMABLES: Record<ConsumableId, { name: string; icon: string; desc: string; max?: number }> = {
  medkit: { name: '医疗包', icon: 'item:medkit', desc: '使用后回复 45 生命并止血。上限 3。', max: 3 },
  battery: { name: '电池', icon: 'item:battery', desc: '使用后为手电补充 60% 电量。', max: 4 },
  decoy: { name: '诱饵', icon: 'item:decoy', desc: '投掷后吸引附近恐龙数秒，便于脱身或绕后。', max: 3 },
  trap: { name: '捕兽夹', icon: 'item:trap', desc: '放置后对踩中的恐龙造成伤害并禁锢。', max: 3 },
  part_barricade: { name: '路障部件', icon: 'item:part_barricade', desc: '加固安全屋围栏/路障的高级部件。' },
  part_light: { name: '照明部件', icon: 'item:part_light', desc: '升级安全屋照明的高级部件。' },
};

export const SYRINGE_ITEM = {
  name: '应急针', icon: 'item:emergency_syringe',
  desc: '生命归零时自动消耗，在最近安全屋复活；上限由医疗台决定。',
};

/* ------------------------------- crafting ------------------------------ */

export interface RecipeDef {
  id: string;
  output: { item: CraftableId | 'syringe'; count: number };
  name: string;
  desc: string;
  icon: string;
  /** Materials consumed. */
  cost: Partial<Record<MaterialId, number>>;
  /** Workbench level required unless unlocked by blueprint. */
  workbenchLevel: number;
  /** Recipe ids grantable by quests. */
  blueprintId?: string;
}

export const RECIPES: RecipeDef[] = [
  { id: 'recipe:medkit', output: { item: 'medkit', count: 1 }, name: '医疗包', desc: '绷带、消毒剂与止痛药。', icon: 'item:medkit', cost: { cloth: 2, chemicals: 1 }, workbenchLevel: 1 },
  { id: 'recipe:battery', output: { item: 'battery', count: 1 }, name: '电池', desc: '拆解电子件拼出的手电电池。', icon: 'item:battery', cost: { electronics: 1, metal: 1 }, workbenchLevel: 1 },
  { id: 'recipe:decoy', output: { item: 'decoy', count: 1 }, name: '诱饵', desc: '用布料与化学品做成的气味诱饵。', icon: 'item:decoy', cost: { cloth: 1, chemicals: 1 }, workbenchLevel: 1 },
  { id: 'recipe:trap', output: { item: 'trap', count: 1 }, name: '捕兽夹', desc: '金属与木料加固的踏板陷阱。', icon: 'item:trap', cost: { metal: 2, wood: 1, cloth: 1 }, workbenchLevel: 2, blueprintId: 'recipe:trap' },
  { id: 'recipe:syringe', output: { item: 'syringe', count: 1 }, name: '应急针', desc: '肾上腺素与止血剂；仅在未达上限时可用。', icon: 'item:emergency_syringe', cost: { chemicals: 2, metal: 1, cloth: 1 }, workbenchLevel: 2, blueprintId: 'recipe:syringe' },
  { id: 'recipe:part_barricade', output: { item: 'part_barricade', count: 1 }, name: '路障部件', desc: '用于加固安全屋围栏与路障。', icon: 'item:part_barricade', cost: { wood: 2, metal: 1 }, workbenchLevel: 2, blueprintId: 'recipe:part_barricade' },
  { id: 'recipe:part_light', output: { item: 'part_light', count: 1 }, name: '照明部件', desc: '用于升级安全屋照明系统。', icon: 'item:part_light', cost: { electronics: 1, metal: 1, chemicals: 1 }, workbenchLevel: 2, blueprintId: 'recipe:part_light' },
];

/* ---------------------------- base upgrades ---------------------------- */

export interface UpgradeLevelDef {
  cost: Partial<Record<MaterialId, number>> & { part_barricade?: number; part_light?: number };
  effect: string;
}

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  icon: string;
  desc: string;
  levels: UpgradeLevelDef[];
}

export const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  lights: {
    id: 'lights', name: '照明系统', icon: 'upgrade:lights', desc: '点亮安全屋周围，压缩夜晚的黑暗与伏击。',
    levels: [
      { cost: { metal: 2, electronics: 1 }, effect: 'L1：安全屋周围 520 范围常亮，夜间可视更清晰。' },
      { cost: { metal: 2, electronics: 2, part_light: 1 }, effect: 'L2：地图标记附近巢穴；安全屋照明范围 +30%。' },
      { cost: { metal: 3, electronics: 2, part_light: 2 }, effect: 'L3：夜间手电视野半径 +15%，照明范围再 +20%。' },
    ],
  },
  barricade: {
    id: 'barricade', name: '围栏与路障', icon: 'upgrade:barricade', desc: '加固安全屋外围，降低营地被袭的风险与损失。',
    levels: [
      { cost: { wood: 3, metal: 1 }, effect: 'L1：营地被袭时不再损失补给上限。' },
      { cost: { wood: 3, metal: 2, part_barricade: 1 }, effect: 'L2：安全屋附近 360 范围内恐龙移动减速 35%。' },
      { cost: { wood: 4, metal: 3, part_barricade: 2 }, effect: 'L3：每次补给额外 +1 弹药包；营地被袭更易击退。' },
    ],
  },
  medical: {
    id: 'medical', name: '医疗台', icon: 'upgrade:medical', desc: '补充医疗物资，并提高应急针上限与复活质量。',
    levels: [
      { cost: { cloth: 2, chemicals: 2 }, effect: 'L1：每次补给获得 1 个医疗包；休息多回复 15 生命。' },
      { cost: { cloth: 3, chemicals: 3, metal: 1 }, effect: 'L2：应急针上限 +1（2→3），复活额外 +15 生命。' },
    ],
  },
  workbench: {
    id: 'workbench', name: '工作台', icon: 'upgrade:workbench', desc: '解锁制作配方；高级工作台能打折并解锁高级配方。',
    levels: [
      { cost: { metal: 2, wood: 2 }, effect: 'L1：解锁基础制作（医疗包/电池/诱饵）。' },
      { cost: { metal: 3, electronics: 2 }, effect: 'L2：解锁高级配方（捕兽夹/应急针/部件）。' },
      { cost: { metal: 3, electronics: 3, chemicals: 1 }, effect: 'L3：制作与升级材料消耗 -15%。' },
    ],
  },
  storage: {
    id: 'storage', name: '储物与补给', icon: 'upgrade:storage', desc: '增加安全屋的补给量，让你走得更远。',
    levels: [
      { cost: { wood: 3, cloth: 1 }, effect: 'L1：每次补给额外 +1 弹药包。' },
      { cost: { wood: 4, metal: 2 }, effect: 'L2：每次补给额外 +2 材料；治疗/弹药补给更充足。' },
    ],
  },
  radio: {
    id: 'radio', name: '无线电与情报', icon: 'upgrade:radio', desc: '监听园区频道，提前发现事件、巢穴与补给。',
    levels: [
      { cost: { electronics: 2, metal: 1 }, effect: 'L1：动态事件提前显示预警；地图显示安全屋。' },
      { cost: { electronics: 2, metal: 2 }, effect: 'L2：地图显示已发现补给点与巢穴。' },
      { cost: { electronics: 3, metal: 2, chemicals: 1 }, effect: 'L3：指南针显示附近霸王龙方位与距离。' },
    ],
  },
  bed: {
    id: 'bed', name: '床铺与休息', icon: 'upgrade:bed', desc: '一个能合眼的地方：存档、恢复，并在安全时段推进天色。',
    levels: [
      { cost: { cloth: 2, wood: 2 }, effect: 'L1：安全屋休息回复 30 生命与体力；自动存档。' },
      { cost: { cloth: 3, wood: 2, metal: 1 }, effect: 'L2：可在安全屋等到黄昏/天亮（不跳过主线夜间危机）。' },
    ],
  },
};

export const UPGRADE_MAX_LEVEL: Record<UpgradeId, number> = {
  lights: 3, barricade: 3, medical: 2, workbench: 3, storage: 2, radio: 3, bed: 2,
};
export const WORKBENCH_DISCOUNT = 0.15;

/* ------------------------------- dinos --------------------------------- */

export interface DinoDef {
  species: DinoSpecies;
  name: string;
  enName: string;
  hp: number;
  speed: number;
  /** Chase / sprint speed. */
  chaseSpeed: number;
  damage: number;
  attackRange: number;
  attackInterval: number;
  /** Detection radius (day). */
  sight: number;
  /** Hearing radius for gunshots/noise events. */
  hearing: number;
  /** Body radius for collisions/hits. */
  radius: number;
  /** Sedation threshold (tranq buildup needed). */
  sedateAt: number;
  /** Seconds sedated after threshold. */
  sedateTime: number;
  weakMul: number;
  boss?: boolean;
  /** If true, this species tends to flee when hurt instead of fighting. */
  skittish?: boolean;
  ambient?: boolean;
}

export const DINOS: Record<DinoSpecies, DinoDef> = {
  trex: {
    species: 'trex', name: '霸王龙', enName: 'TYRANNOSAURUS REX', hp: 2600, speed: 82, chaseSpeed: 142, damage: 46,
    attackRange: 150, attackInterval: 1.55, sight: 780, hearing: 1000, radius: 78, sedateAt: 240, sedateTime: 4,
    weakMul: 2.2, boss: true,
  },
  raptor: {
    species: 'raptor', name: '迅猛龙', enName: 'VELOCIRAPTOR', hp: 160, speed: 118, chaseSpeed: 228, damage: 16,
    attackRange: 74, attackInterval: 0.95, sight: 520, hearing: 560, radius: 26, sedateAt: 100, sedateTime: 12, weakMul: 1.6,
  },
  dilophosaurus: {
    species: 'dilophosaurus', name: '双脊龙', enName: 'DILOPHOSAURUS', hp: 130, speed: 92, chaseSpeed: 160, damage: 12,
    attackRange: 250, attackInterval: 2.0, sight: 560, hearing: 500, radius: 26, sedateAt: 100, sedateTime: 14, weakMul: 1.5,
  },
  gallimimus: {
    species: 'gallimimus', name: '似鸡龙', enName: 'GALLIMIMUS', hp: 90, speed: 130, chaseSpeed: 240, damage: 6,
    attackRange: 60, attackInterval: 1.4, sight: 460, hearing: 500, radius: 24, sedateAt: 80, sedateTime: 14,
    weakMul: 1.4, skittish: true, ambient: true,
  },
  brachiosaurus: {
    species: 'brachiosaurus', name: '腕龙', enName: 'BRACHIOSAURUS', hp: 1400, speed: 34, chaseSpeed: 54, damage: 30,
    attackRange: 150, attackInterval: 2.6, sight: 420, hearing: 420, radius: 64, sedateAt: 220, sedateTime: 8,
    weakMul: 1.8, ambient: true,
  },
  triceratops: {
    species: 'triceratops', name: '三角龙', enName: 'TRICERATOPS', hp: 900, speed: 48, chaseSpeed: 132, damage: 34,
    attackRange: 110, attackInterval: 1.9, sight: 440, hearing: 500, radius: 48, sedateAt: 180, sedateTime: 9,
    weakMul: 1.8, ambient: true,
  },
};

/* --------------------------- starting economy -------------------------- */

export const START_ITEMS: Record<ConsumableId, number> = {
  medkit: 1, battery: 1, decoy: 0, trap: 0, part_barricade: 0, part_light: 0,
};
export const START_MATERIALS: Record<MaterialId, number> = {
  electronics: 1, metal: 2, cloth: 1, chemicals: 1, wood: 1,
};
export const START_SYRINGES = 2;
export const SYRINGE_CAP_BASE = 2;
export const SYRINGE_CAP_MEDICAL = 3;
export const PLAYER_MAX_HP = 100;
export const PLAYER_BASE_SPEED = 182;
export const PLAYER_SPRINT_SPEED = 282;
export const PLAYER_DODGE_SPEED = 470;
export const PLAYER_DODGE_DURATION = 0.26;
export const PLAYER_DODGE_IFRAMES = 0.3;
export const PLAYER_DODGE_COOLDOWN = 0.78;
export const STAMINA_MAX = 100;
export const SPRINT_COST_PER_SEC = 17;
export const STAMINA_REGEN_PER_SEC = 19;
export const DODGE_STAMINA_COST = 18;
export const SKILL_STAMINA_COST = 0;
export const FLASHLIGHT_DRAIN_PER_SEC = 0.62;
export const BATTERY_RESTORE = 60;

export const WEAPON_SLOT_LABEL: Record<WeaponSlotKey, string> = { primary1: '主武器 I', primary2: '主武器 II', tool: '工具' };
export const DIFFICULTIES: Record<Difficulty, { name: string; desc: string; syringes: number }> = {
  survival: { name: '生存', desc: '初始 2 支应急针（医疗台可升至 3）；死亡后自动消耗并在最近安全屋复活。', syringes: START_SYRINGES },
  hardcore: { name: '硬核单命', desc: '0 支应急针；生命归零即本局失败，死亡后无法复活。', syringes: 0 },
};
export const ENDING_TIER_LABEL: Record<EndingTier, string> = { dawn: '黎明结局', survivor: '幸存者结局' };
export const DIFFICULTY_DEFAULT: Difficulty = 'survival';
