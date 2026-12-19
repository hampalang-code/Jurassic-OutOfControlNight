import type { CharacterId } from './types';

export interface AttackSpec {
  kind: 'melee' | 'ranged';
  damage: number;
  stagger: number;
  range: number;
  /** Melee cone in radians. */
  arc: number;
  cooldown: number;
  projectileSpeed: number;
  noise: number;
}

export interface CharacterKit {
  id: CharacterId;
  maxHp: number;
  speed: number;
  dodge: {
    speed: number;
    duration: number;
    iframes: number;
    cooldown: number;
  };
  attack: AttackSpec;
  skill: {
    cooldown: number;
  };
  /** 1–3 stars, shown on the character select card. */
  difficulty: 1 | 2 | 3;
}

export const PLAYER_MAX_HP = 100;
export const PLAYER_SPEED = 238;
export const DODGE_SPEED = 820;
export const DODGE_DURATION = 0.17;
export const DODGE_IFRAMES = 0.3;
export const DODGE_COOLDOWN = 1.15;

export const CHARACTER_KITS: Record<CharacterId, CharacterKit> = {
  grant: {
    id: 'grant',
    maxHp: PLAYER_MAX_HP,
    speed: PLAYER_SPEED,
    dodge: { speed: DODGE_SPEED, duration: DODGE_DURATION, iframes: DODGE_IFRAMES, cooldown: DODGE_COOLDOWN },
    attack: { kind: 'melee', damage: 24, stagger: 30, range: 128, arc: 1.95, cooldown: 0.55, projectileSpeed: 0, noise: 220 },
    skill: { cooldown: 12 },
    difficulty: 2,
  },
  sattler: {
    id: 'sattler',
    maxHp: PLAYER_MAX_HP,
    speed: PLAYER_SPEED,
    dodge: { speed: DODGE_SPEED, duration: DODGE_DURATION, iframes: DODGE_IFRAMES, cooldown: DODGE_COOLDOWN },
    attack: { kind: 'melee', damage: 16, stagger: 23, range: 112, arc: 1.8, cooldown: 0.5, projectileSpeed: 0, noise: 200 },
    skill: { cooldown: 15 },
    difficulty: 1,
  },
  malcolm: {
    id: 'malcolm',
    maxHp: PLAYER_MAX_HP,
    speed: PLAYER_SPEED,
    dodge: { speed: DODGE_SPEED, duration: DODGE_DURATION, iframes: DODGE_IFRAMES, cooldown: DODGE_COOLDOWN },
    attack: { kind: 'ranged', damage: 10, stagger: 12, range: 370, arc: 0.5, cooldown: 0.6, projectileSpeed: 720, noise: 160 },
    skill: { cooldown: 14 },
    difficulty: 3,
  },
  muldoon: {
    id: 'muldoon',
    maxHp: PLAYER_MAX_HP,
    speed: PLAYER_SPEED,
    dodge: { speed: DODGE_SPEED, duration: DODGE_DURATION, iframes: DODGE_IFRAMES, cooldown: DODGE_COOLDOWN },
    attack: { kind: 'ranged', damage: 18, stagger: 25, range: 450, arc: 0.5, cooldown: 0.62, projectileSpeed: 900, noise: 190 },
    skill: { cooldown: 9 },
    difficulty: 2,
  },
};

export function getCharacterKit(id: CharacterId): CharacterKit {
  return CHARACTER_KITS[id];
}

/* Enemy tuning shared by the session AI. All creatures are non-lethal. */
export const ENEMY_TUNING = {
  raptor: {
    maxHp: 72,
    speed: 232,
    chaseSpeed: 252,
    sightRange: 330,
    sightHalfAngle: 0.95,
    hearingRange: 190,
    attackRange: 82,
    attackDamage: 18,
    windup: 0.42,
    recover: 0.65,
    cooldown: 1.0,
    height: 152,
  },
  dilophosaurus: {
    maxHp: 58,
    speed: 120,
    chaseSpeed: 140,
    sightRange: 320,
    sightHalfAngle: 0.85,
    hearingRange: 170,
    attackRange: 300,
    attackDamage: 10,
    windup: 0.78,
    recover: 1.0,
    cooldown: 1.7,
    height: 158,
  },
  trex: {
    maxHp: 9999,
    speed: 145,
    chaseSpeed: 178,
    sightRange: 560,
    sightHalfAngle: 1.15,
    hearingRange: 240,
    attackRange: 170,
    attackDamage: 35,
    windup: 0.62,
    recover: 1.15,
    cooldown: 1.0,
    height: 390,
  },
  gallimimus: {
    maxHp: 1,
    speed: 420,
    chaseSpeed: 420,
    sightRange: 0,
    sightHalfAngle: 0,
    hearingRange: 0,
    attackRange: 55,
    attackDamage: 12,
    windup: 0,
    recover: 0,
    cooldown: 0,
    height: 145,
  },
} as const;

export const ARCHIVE_TOTAL = 9;
export const PERSONAL_NODE_COUNT = 3;
