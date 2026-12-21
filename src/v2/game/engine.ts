/**
 * v2.0 game engine: simulation, combat, dino AI, exploration, quests, events, safehouses,
 * day/night, save checkpoints and HUD/pause/base model builders.
 * Rendering is delegated to V2Renderer; UI to V2UI; persistence/flow to App via EngineHost.
 */
import type { AudioEngine, MusicMood, SfxName } from '../../audio';
import { getVoiceClip } from '../../audio/voice-manifest';
import type {
  ArchiveModel, BaseAction, BaseModel, BaseRecipeRow, BaseUpgradeRow, BaseWaitOption, CostModel,
  DialogueChoice, DialogueData, DialogueLine, DialogueResult, EndingStats, HelpModel, HudMarker,
  HudModel, HudWeapon, InventoryModel, MapMarkerModel, MapModel, PauseModel, QuestLogItem,
  Settings, ToastKind, TouchAction, V2UI,
} from '../ui/contract';
import { InputManager } from '../core/input';
import { angleDiff, angleTo, clamp, clamp01, dist, formatTime, hashString, makeRng, norm } from '../core/util';
import {
  AMMO, BATTERY_RESTORE, CHARACTERS, CONSUMABLES, DIFFICULTIES, DINOS, FLASHLIGHT_DRAIN_PER_SEC,
  MATERIALS, PLAYER_BASE_SPEED, PLAYER_DODGE_COOLDOWN, PLAYER_DODGE_DURATION, PLAYER_DODGE_IFRAMES,
  PLAYER_DODGE_SPEED, PLAYER_MAX_HP, PLAYER_SPRINT_SPEED, RECIPES, SKILL_STAMINA_COST,
  SPRINT_COST_PER_SEC, STAMINA_MAX, STAMINA_REGEN_PER_SEC, START_ITEMS, START_MATERIALS,
  START_SYRINGES, SYRINGE_CAP_BASE, SYRINGE_CAP_MEDICAL, TOOLS, UPGRADES, UPGRADE_MAX_LEVEL,
  WEAPONS, WEAPON_SLOT_LABEL, WORKBENCH_DISCOUNT,
} from './data';
import {
  CHAPTER_OUTRO_RADIO, CHAPTER_REGION, MAIN_STEPS, PHASE_INFO,
} from './chapters';
import {
  ARCHIVE_IDS, LOG_IDS, NPC_RESCUE_QUEST, SAFEHOUSE_IDS, SIDE_QUEST_IDS, nodeId,
} from '../content/ids';
import type {
  ArchiveDef, ContentPack, DynamicEventDef, EndingDef, LogDef, NpcDef,
  NodeDef, QuestStep, ScriptEntry, SideQuestDef,
} from '../content/types';
import type { V2MapDef, V2Obstacle, V2Safehouse } from '../world/types';
import type {
  AmmoId, BaseState, ChapterId, CharacterId, ConsumableId, CraftableId, Difficulty, DinoSpecies,
  EndingTier, MaterialId, MetaSave, NpcId, NpcStatus, RegionId, RunSave, SideQuestState,
  TimePhase, UpgradeId, WeaponId, WeaponSlotKey,
} from './types';
import type {
  RenderActor, RenderDecal, RenderDynamicLight, RenderEffect, RenderEnv, RenderMarker,
  RenderPickup, RenderScene, V2Renderer,
} from './renderer';
import type { AnimName } from '../art/contract';
import * as Eco from './economy';
import * as Prog from './progression';

export interface EngineHost {
  content: ContentPack;
  maps: Record<RegionId, V2MapDef>;
  audio: AudioEngine;
  ui: V2UI;
  input: InputManager;
  getMeta(): MetaSave;
  getSettings(): Settings;
  saveRun(run: RunSave, checkpoint: RunSave['checkpoint']): void;
  unlockCodex(kind: 'archive' | 'log' | 'npc', id: string): void;
  portraitUrl(id: string): string;
  openArchive(id: string): Promise<void>;
  onChapterComplete(run: RunSave, chapter: ChapterId): void;
  onEnding(run: RunSave): void;
  onRunFailed(run: RunSave, reason: string): void;
}

interface PlayerRuntime {
  x: number;
  y: number;
  facing: number;
  aim: number;
  hp: number;
  stamina: number;
  exhausted: boolean;
  dodging: boolean;
  dodgeT: number;
  dodgeDx: number;
  dodgeDy: number;
  iframesT: number;
  invulnT: number;
  fireCd: number;
  reloading: boolean;
  reloadT: number;
  reloadMax: number;
  hitFlash: number;
  hurtT: number;
  speedBoostT: number;
  moving: boolean;
  sprinting: boolean;
  aimActive: boolean;
  hidden: boolean;
  battery: number;
  noiseT: number;
  senseT: number;
  medkitCd: number;
  stepT: number;
  breathT: number;
  /** Presentation-only motion state (round 1 motion polish). */
  vx: number;
  vy: number;
  moveBlend: number;
  recoilT: number;
  recoilKick: number;
  meleeT: number;
  meleeLungeT: number;
  meleeDx: number;
  meleeDy: number;
  dodgeMaxT: number;
  dodgeGhostT: number;
}

interface GhostRuntime {
  id: string;
  x: number;
  y: number;
  facing: number;
  ttl: number;
  max: number;
}

type DinoState = 'idle' | 'patrol' | 'wander' | 'alert' | 'chase' | 'attack' | 'stunned' | 'sedated' | 'flee' | 'dead';

interface DinoRuntime {
  id: string;
  species: DinoSpecies;
  x: number;
  y: number;
  facing: number;
  hp: number;
  maxHp: number;
  state: DinoState;
  stateT: number;
  anim: 'idle' | 'walk' | 'run' | 'attack' | 'hurt' | 'roar' | 'limp' | 'death';
  animT: number;
  behavior: 'ambient' | 'patrol' | 'hunt' | 'boss';
  homeX: number;
  homeY: number;
  radius: number;
  group?: string;
  phases?: TimePhase[];
  requires?: string;
  waypoints?: Array<{ x: number; y: number }>;
  waypointIdx: number;
  active: boolean;
  dead: boolean;
  corpseT: number;
  sedation: number;
  sedatedUntil: number;
  stunUntil: number;
  attackCd: number;
  windupT: number;
  windupKind: 'melee' | 'spit' | 'charge' | null;
  hitFlash: number;
  aggroT: number;
  lastSeenT: number;
  lastSeenX: number;
  lastSeenY: number;
  path: Array<{ x: number; y: number }>;
  pathIdx: number;
  pathCd: number;
  transient: boolean;
  eventId?: string;
  zapCd: number;
  slowT: number;
  roarT: number;
  stepT: number;
  alerted: boolean;
  introRoar: boolean;
  dropDone: boolean;
  fleeT: number;
  idleT: number;
  wanderX: number;
  wanderY: number;
  breakCd: number;
  roarAnimT: number;
  roarCd: number;
  /** Presentation-only motion state (never used by hit tests / gameplay). */
  turnVis: number;
  lungeVis: number;
  lungeDx: number;
  lungeDy: number;
  lungeDist: number;
  flinch: number;
}

interface PickupRuntime {
  id: string;
  x: number;
  y: number;
  kind: 'weapon' | 'ammo' | 'supplies' | 'material' | 'quest';
  weapon?: WeaponId;
  ammo?: AmmoId;
  ammoAmount?: number;
  material?: MaterialId;
  materialAmount?: number;
  items?: Partial<Record<ConsumableId, number>>;
  label: string;
  icon?: string;
  radius: number;
  expireAt?: number;
  questId?: string;
}

interface BarrelRuntime {
  id: string;
  propIndex: number;
  x: number;
  y: number;
  exploded: boolean;
}

interface InteractRuntime {
  id: string;
  x: number;
  y: number;
  radius: number;
  kind: 'main' | 'archive' | 'log' | 'node' | 'quest' | 'safehouse' | 'npc' | 'weapon';
  label: string;
  prompt: string;
  active: boolean;
  used: boolean;
  data?: unknown;
}

interface RadioEntry {
  key: string | null;
  speaker: string;
  text: string;
  radio: boolean;
  time: number;
  source: 'radio' | 'node' | 'event';
}

interface TrapRuntime {
  id: string;
  x: number;
  y: number;
  ttl: number;
  armed: boolean;
  owner: 'skill' | 'item';
}

interface DecoyRuntime {
  id: string;
  x: number;
  y: number;
  ttl: number;
}

interface ProjectileRuntime {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  damage: number;
  weakMul: number;
  source: 'player' | 'dino';
  weaponId?: WeaponId;
  pellet?: boolean;
  rangeLeft: number;
  maxRange: number;
  tranq?: number;
  flare?: boolean;
  color?: string;
  fromX: number;
  fromY: number;
  hitRadius: number;
  sedateBonus?: number;
  slow?: boolean;
}

interface BaseRuntimeState {
  id: string;
  safehouse: V2Safehouse;
}

const PLAYER_RADIUS = 18;
const EXPLORE_CELL = 160;
const INTERACT_RANGE = 96;
const WEAPON_PICK_RANGE = 82;
const AUTO_PICK_RANGE = 44;
const MAX_HP_PLAYER = PLAYER_MAX_HP;
const VIEW_DAY = 660;
const VIEW_NIGHT = 560;

function makeId(prefix: string, n: number): string {
  return `${prefix}${n}`;
}

function encodeBits(bits: Set<number>, total: number): string {
  let out = '';
  const bytes = Math.ceil(total / 8);
  for (let b = 0; b < bytes; b += 1) {
    let v = 0;
    for (let i = 0; i < 8; i += 1) {
      if (bits.has(b * 8 + i)) v |= 1 << i;
    }
    out += v.toString(16).padStart(2, '0');
  }
  return out;
}
function decodeBits(hex: string, total: number): Set<number> {
  const bits = new Set<number>();
  for (let i = 0; i < total; i += 1) {
    const byte = parseInt(hex.slice(Math.floor(i / 8) * 2, Math.floor(i / 8) * 2 + 2), 16);
    if (!Number.isNaN(byte) && byte & (1 << (i % 8))) bits.add(i);
  }
  return bits;
}

function sfxName(name: string): SfxName {
  return name as SfxName;
}

function emptyMeta(): MetaSave {
  return {
    version: 2,
    endings: {
      grant: { dawn: false, survivor: false }, sattler: { dawn: false, survivor: false },
      malcolm: { dawn: false, survivor: false }, muldoon: { dawn: false, survivor: false },
    },
    codex: { archives: [], logs: [], npcs: [], endingsSeen: [] },
    settings: { volume: 0.8, muted: false, voiceEnabled: true, aimAssist: true },
    updatedAt: Date.now(),
  };
}

export class GameEngine {
  private readonly host: EngineHost;
  private readonly renderer: V2Renderer;
  private readonly input: InputManager;
  private run: RunSave;
  private map: V2MapDef;
  private content: ContentPack;
  private player: PlayerRuntime;
  private dinos: DinoRuntime[] = [];
  private pickups: PickupRuntime[] = [];
  private barrels: BarrelRuntime[] = [];
  private interactables: InteractRuntime[] = [];
  private decals: RenderDecal[] = [];
  private effects: RenderEffect[] = [];
  private traps: TrapRuntime[] = [];
  private decoys: DecoyRuntime[] = [];
  private projectiles: ProjectileRuntime[] = [];
  private radioQueue: RadioEntry[] = [];
  private radioTime = 0;
  private radioActive = false;
  private radioStartedAt = 0;
  private radioSuspend = false;
  private effectsSeq = 0;
  private projectilesSeq = 0;
  private trapSeq = 0;
  private decoySeq = 0;
  private eventSeq = 0;
  private time = 0;
  private playTime = 0;
  private phase: TimePhase;
  private darkness = 0;
  private flash = 0;
  private lightningT = 6;
  private lightningFlashT = 0;
  private pendingChapterEnd: ChapterId | null = null;
  private pendingEndAt = 0;
  private running = false;
  private paused = false;
  private modalBusy = false;
  private rafId = 0;
  private lastTs = 0;
  private hudAccum = 0;
  private prompt: { text: string; key: string; target: InteractRuntime } | null = null;
  private promptPickup: PickupRuntime | null = null;
  private currentSafehouseId: string | null = null;
  private baseOpen = false;
  private lastMusic = '';
  private lastRain = -1;
  private heartbeatT = 0;
  private footstepsEnemyT = 0;
  private godMode = false;
  private exploredBits = new Set<number>();
  private exploredCols = 0;
  private exploredRows = 0;
  private senseUntil = 0;
  private banner: { title: string; detail?: string; kind?: string; until: number } | null = null;
  private eventWarned = new Set<string>();
  private rng: () => number;
  private difficulty: Difficulty;
  private character: CharacterId;
  private flashOn = true;
  private hurtValue = 0;
  private dangerValue = 0;
  private lastPromptKey = '';
  private lastPromptText = '';
  private baseNotice = '';
  private npcDoneShown = new Set<string>();
  private eventDinoIds = new Set<string>();
  private ended = false;
  private lastInteractAt = 0;

  constructor(host: EngineHost, renderer: V2Renderer, run: RunSave) {
    this.host = host;
    this.renderer = renderer;
    this.content = host.content;
    this.input = host.input;
    this.run = run;
    this.character = run.character;
    this.difficulty = run.difficulty;
    this.map = host.maps[run.region];
    this.rng = makeRng(hashString(`${run.character}:${run.chapter}:${Math.floor(run.savedAt || 0)}`));
    this.phase = run.phase;
    const info = PHASE_INFO[this.phase] ?? PHASE_INFO.day;
    this.darkness = info.darkness;
    this.player = {
      x: run.player.x, y: run.player.y, facing: run.player.facing, aim: run.player.facing,
      hp: run.player.hp, stamina: run.player.stamina, exhausted: false,
      dodging: false, dodgeT: 0, dodgeDx: 0, dodgeDy: 0, iframesT: 0, invulnT: 0,
      fireCd: 0, reloading: false, reloadT: 0, reloadMax: 0, hitFlash: 0, hurtT: 0,
      speedBoostT: 0, moving: false, sprinting: false, aimActive: false, hidden: false,
      battery: run.player.battery ?? 100, noiseT: 0, senseT: 0, medkitCd: 0, stepT: 0, breathT: 0,
      vx: 0, vy: 0, moveBlend: 0, recoilT: 0, recoilKick: 0, meleeT: 0, meleeLungeT: 0, meleeDx: 0, meleeDy: 0,
      dodgeMaxT: PLAYER_DODGE_DURATION, dodgeGhostT: 0,
    };
    this.flashOn = run.player.flashlightOn;
    this.exploredCols = Math.ceil(this.map.width / EXPLORE_CELL);
    this.exploredRows = Math.ceil(this.map.height / EXPLORE_CELL);
    this.exploredBits = decodeBits(run.explored || '', this.exploredCols * this.exploredRows);
    if (run.player.x === 0 && run.player.y === 0) {
      this.player.x = this.map.entry.x;
      this.player.y = this.map.entry.y;
      this.player.facing = this.map.entry.facing ?? 0;
      this.player.aim = this.player.facing;
    }
    this.input = host.input;
  }

  /* ------------------------------- lifecycle ------------------------------ */

  start(): void {
    if (this.running) return;
    this.ended = false;
    this.running = true;
    this.paused = false;
    this.modalBusy = false;
    this.lastTs = 0;
    this.renderer.setMap(this.map);
    this.buildWorld();
    this.input.setEnabled(true);
    this.host.ui.startGame();
    this.markExplored(this.player.x, this.player.y, 260);
    // chapter intro radio + voice preload
    this.preloadChapterVoice();
    const intro = this.content.radio[this.chapterIntroKey()] || [];
    if (intro.length) this.queueRadioSeq(this.chapterIntroKey(), { interrupt: true, source: 'radio' });
    const charIntro = this.content.radio[`char_intro_${this.character}`];
    if (charIntro && charIntro.length) this.queueRadioSeqKeys(charIntro);
    if (this.run.chapter === 2 && this.character !== 'grant') this.queueRadioSeq('ch2_kids_other');
    // Let the chapter + character intro breathe before the first dynamic event.
    if (this.run.events && !this.run.events.active && !(this.run.events.done?.length) && !(this.run.events.resolved?.length)) {
      this.run.events.nextAt = Math.max(this.run.events.nextAt ?? 0, 62);
    }
    if (this.run.chapter === 3 && this.questState('sq-ch3-03') === undefined) {
      this.startRadioAutoQuest('sq-ch3-03');
    }
    this.syncMusic(true);
    this.syncRain(true);
    this.host.saveRun(this.run, 'chapter');
    this.hudAccum = 0;
    this.rafId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.running = false;
    this.paused = false;
    this.hitStopT = 0;
    this.slowMoT = 0;
    this.kickX = 0;
    this.kickY = 0;
    this.ghosts = [];
    this.input.setEnabled(false);
    this.input.reset();
    this.host.audio.stopVoice();
    this.host.ui.stopGame();
  }

  pause(): void {
    if (!this.running || this.paused) return;
    this.paused = true;
    this.input.setEnabled(false);
    this.input.reset();
    this.suspendRadio();
  }

  resume(): void {
    if (!this.running) return;
    this.paused = false;
    this.lastTs = 0;
    this.input.setEnabled(this.host.ui.getModal() === 'none');
    this.resumeRadio();
  }

  isRunning(): boolean {
    return this.running;
  }
  isPaused(): boolean {
    return this.paused;
  }
  getRun(): RunSave {
    return this.run;
  }
  getMap(): V2MapDef {
    return this.map;
  }
  getPlayerPos(): { x: number; y: number; aim: number; facing: number } {
    return { x: this.player.x, y: this.player.y, aim: this.player.aim, facing: this.player.facing };
  }
  getDinos(): DinoRuntime[] {
    return this.dinos;
  }

  private frame = (ts: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.frame);
    if (!this.lastTs) this.lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.0001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    if (this.paused || this.modalBusy || this.baseOpen) return;
    if (this.host.ui.getModal() !== 'none' && !this.ended) {
      // UI modality not driven by engine (e.g. pause/archive); hold simulation.
      return;
    }
    // Presentation-only hit-stop / slow-motion: freeze or slow simulation, keep rendering.
    let simDt = dt;
    if (this.hitStopT > 0) {
      this.hitStopT = Math.max(0, this.hitStopT - dt);
      simDt = 0;
    } else if (this.slowMoT > 0) {
      this.slowMoT = Math.max(0, this.slowMoT - dt);
      simDt = dt * 0.34;
    }
    if (simDt > 0) {
      this.time += simDt;
      this.playTime += simDt;
      this.run.timeSec = Math.round(this.playTime);
      this.update(simDt);
    }
    this.render(dt);
    this.hudAccum += dt;
    if (this.hudAccum >= 0.07) {
      this.hudAccum = 0;
      this.pushHud();
    }
  };

  private chapterIntroKey(): string {
    return `ch${this.run.chapter}_intro`;
  }

  private preloadChapterVoice(): void {
    const keys = new Set<string>();
    for (const [k, e] of Object.entries(this.content.script)) {
      if (e.group !== 'npc' && e.group !== 'quest' && e.group !== 'event') continue;
      if (this.map && this.chapterForScript(k) === this.run.chapter) keys.add(k);
    }
    if (this.run.chapter) keys.add(`chapter:${this.run.chapter}`);
    for (const a of this.content.archives) if (a.chapter === this.run.chapter) keys.add(a.voiceKey);
    for (const n of this.content.nodes) if (n.chapter === this.run.chapter && n.character === this.character) keys.add(n.voiceKey);
    // preload all short clips referenced by this chapter's radio/NPC/quest/event lines
    for (const seq of Object.keys(this.content.radio)) {
      if (seq.startsWith(`ch${this.run.chapter}`) || seq.startsWith('sq_ch3') || seq.startsWith('char_intro_') || seq === 'ch2_kids_other') {
        for (const k of this.content.radio[seq]) if (this.content.script[k]) keys.add(k);
      }
    }
    for (const npc of Object.values(this.content.npcs)) {
      if (npc.chapter !== this.run.chapter) continue;
      for (const k of [...npc.greeting, ...npc.idle, ...(npc.questOffers ?? []).flatMap((q) => q.lines)]) keys.add(k);
      for (const arr of Object.values(npc.questActive ?? {})) for (const k of arr) keys.add(k);
      for (const arr of Object.values(npc.questDone ?? {})) for (const k of arr) keys.add(k);
    }
    for (const q of this.content.sideQuests) {
      if (q.chapter !== this.run.chapter) continue;
      for (const k of [...(q.radioOffer ?? []), ...(q.radioDone ?? [])]) keys.add(k);
    }
    for (const e of this.content.events) if (e.chapter === this.run.chapter) keys.add(e.textKey);
    const list = [...keys].filter((k) => k in this.content.script);
    if (list.length) void this.host.audio.preloadVoice(list);
  }

  private chapterForScript(key: string): ChapterId {
    const s = this.content.script[key];
    if (!s) return this.run.chapter;
    if (key.includes('ch1') || key.includes('_ch1')) return 1;
    if (key.includes('ch2') || key.includes('_ch2')) return 2;
    if (key.includes('ch3') || key.includes('_ch3')) return 3;
    if (s.group === 'npc') {
      for (const npc of Object.values(this.content.npcs)) {
        if ([...npc.greeting, ...npc.idle, ...(npc.questOffers ?? []).flatMap((q) => q.lines)].includes(key)) return npc.chapter;
        if (Object.values(npc.questActive ?? {}).some((a) => a.includes(key))) return npc.chapter;
        if (Object.values(npc.questDone ?? {}).some((a) => a.includes(key))) return npc.chapter;
      }
    }
    if (s.group === 'quest') {
      for (const q of this.content.sideQuests) {
        if ([...(q.radioOffer ?? []), ...(q.radioDone ?? [])].includes(key)) return q.chapter;
      }
    }
    return this.run.chapter;
  }

  /* ------------------------------- player input --------------------------- */

  touchMove(x: number, y: number): void {
    this.input.setTouchMove(x, y);
  }
  touchAim(x: number, y: number, firing: boolean): void {
    this.input.setTouchAim(x, y, firing);
  }
  touchSprint(active: boolean): void {
    this.input.setTouchSprint(active);
  }
  touchAction(action: TouchAction): void {
    if (action === 'pause') return;
    this.input.press(action);
  }

  /* ------------------------------- runtime extras ------------------------- */

  private skillCd = 0;
  private skillMax = 18;
  private noises: Array<{ x: number; y: number; radius: number; kind: string; ttl: number }> = [];
  private timedLights: Array<{ id: string; x: number; y: number; radius: number; color: string; intensity: number; ttl: number; flicker: number }> = [];
  private burnZones: Array<{ id: string; x: number; y: number; radius: number; until: number; tickT: number }> = [];
  private hiddenProps: number[] = [];
  private lastShotAt = -99;
  private zapPadT = 0;
  private lastDamageCause = '';
  private pausedAtRadio = false;
  private musicTimer = 0;
  private rainNow = 0.4;
  private stormNow = 0;
  private stompCd = 0;
  /** Presentation-only feedback timers (round 1 motion polish). */
  private hitStopT = 0;
  private slowMoT = 0;
  private kickX = 0;
  private kickY = 0;
  private ghosts: GhostRuntime[] = [];
  private ghostSeq = 0;

  /* --------------------------------- update -------------------------------- */

  private update(dt: number): void {
    this.updateEffects(dt);
    this.updateTimers(dt);
    this.updatePlayer(dt);
    this.updateProjectiles(dt);
    this.updateDinos(dt);
    this.updateTrapsAndDecoys(dt);
    this.updatePickups(dt);
    this.updateInteractables();
    this.updateEvents(dt);
    this.updateRadio(dt);
    this.updateEnvironment(dt);
    this.updateAudioState(dt);
    this.updatePendingEnd(dt);
    this.updateDiscovery();
    this.run.player.x = this.player.x;
    this.run.player.y = this.player.y;
    this.run.player.facing = this.player.facing;
    this.run.player.hp = Math.round(this.player.hp * 10) / 10;
    this.run.player.stamina = Math.round(this.player.stamina * 10) / 10;
    this.run.player.battery = Math.round(this.player.battery * 10) / 10;
    this.run.player.flashlightOn = this.flashOn;
    this.flashOn = this.flashOn && this.player.battery > 0;
  }

  private updateTimers(dt: number): void {
    this.hurtValue = Math.max(0, this.hurtValue - dt * 2.4);
    this.dangerValue = Math.max(0, this.dangerValue - dt * 0.8);
    this.zapPadT = Math.max(0, this.zapPadT - dt);
    const kickDamp = Math.exp(-dt * 15);
    this.kickX *= kickDamp;
    this.kickY *= kickDamp;
    if (Math.abs(this.kickX) < 0.05) this.kickX = 0;
    if (Math.abs(this.kickY) < 0.05) this.kickY = 0;
    for (const g of this.ghosts) g.ttl -= dt;
    if (this.ghosts.length) this.ghosts = this.ghosts.filter((g) => g.ttl > 0);
    for (const n of this.noises) n.ttl -= dt;
    this.noises = this.noises.filter((n) => n.ttl > 0);
    for (const l of this.timedLights) l.ttl -= dt;
    this.timedLights = this.timedLights.filter((l) => l.ttl > 0);
    this.lightningFlashT = Math.max(0, this.lightningFlashT - dt);
    this.flash = this.lightningFlashT > 0 ? Math.min(0.7, this.lightningFlashT * 2.4) : 0;
    if (this.banner && this.time >= this.banner.until) this.banner = null;
    for (const z of this.burnZones) {
      z.tickT -= dt;
      if (z.tickT <= 0) {
        z.tickT = 0.45;
        for (const d of this.dinos) {
          if (d.dead || !d.active) continue;
          if (dist(d.x, d.y, z.x, z.y) < z.radius + d.radius) {
            this.damageDino(d, 7 + (d.species === 'trex' ? 4 : 0), { weak: false, source: 'flare' });
          }
        }
      }
    }
    this.burnZones = this.burnZones.filter((z) => z.until > this.time);
  }

  private updateEffects(dt: number): void {
    for (const e of this.effects) e.age += dt;
    if (this.effects.length) this.effects = this.effects.filter((e) => e.age < e.ttl);
  }

  private addEffect(kind: RenderEffect['kind'], x: number, y: number, opts: { x2?: number; y2?: number; radius?: number; color?: string; ttl?: number } = {}): void {
    this.effectsSeq += 1;
    this.effects.push({
      id: makeId('fx', this.effectsSeq), kind, x, y, x2: opts.x2, y2: opts.y2, radius: opts.radius,
      color: opts.color, age: 0, ttl: opts.ttl ?? 0.2,
    });
  }

  private emitNoise(x: number, y: number, radius: number, kind: string): void {
    this.noises.push({ x, y, radius, kind, ttl: 0.65 });
    if (kind === 'gun' || kind === 'explosion') this.lastShotAt = this.time;
    if (kind === 'gun' || kind === 'explosion') this.player.noiseT = 2.6;
  }

  private findHideZone(): boolean {
    const p = this.player;
    for (const z of this.map.hideZones) {
      if (p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h) return true;
    }
    return false;
  }

  private currentWeaponId(): WeaponId {
    const w = this.run.weapons;
    if (w.active === 'primary1' && w.primary1) return w.primary1.id;
    if (w.active === 'primary2' && w.primary2) return w.primary2.id;
    return 'pistol';
  }

  /** Push a fading dodge afterimage (render-only; nothing in gameplay reads this list). */
  private pushGhost(): void {
    const p = this.player;
    this.ghostSeq += 1;
    this.ghosts.push({
      id: makeId('ghost', this.ghostSeq), x: p.x, y: p.y,
      facing: Math.atan2(p.dodgeDy, p.dodgeDx), ttl: 0.3, max: 0.3,
    });
    if (this.ghosts.length > 10) this.ghosts.splice(0, this.ghosts.length - 10);
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    p.fireCd = Math.max(0, p.fireCd - dt);
    p.iframesT = Math.max(0, p.iframesT - dt);
    p.invulnT = Math.max(0, p.invulnT - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt * 4);
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.speedBoostT = Math.max(0, p.speedBoostT - dt);
    p.medkitCd = Math.max(0, p.medkitCd - dt);
    p.noiseT = Math.max(0, p.noiseT - dt);
    p.senseT = Math.max(0, p.senseT - dt);
    p.breathT -= dt;
    p.recoilT = Math.max(0, p.recoilT - dt);
    p.meleeT = Math.max(0, p.meleeT - dt);
    p.meleeLungeT = Math.max(0, p.meleeLungeT - dt);
    this.skillCd = Math.max(0, this.skillCd - dt);
    this.flash = Math.max(this.flash, 0);

    // ---- aim ----
    const settings = this.host.getSettings();
    const touchAim = this.input.getTouchAim();
    const touchAimLen = Math.hypot(touchAim.x, touchAim.y);
    const mouse = this.input.getMouse();
    let aim = p.aim;
    let aimActive = false;
    if (touchAimLen > 0.28) {
      aim = Math.atan2(touchAim.y, touchAim.x);
      aimActive = true;
      if (settings.aimAssist) aim = this.assistAim(aim, 0.42, 760);
    } else if (mouse.active) {
      const w = this.renderer.screenToWorld(mouse.x, mouse.y);
      if (dist(w.x, w.y, p.x, p.y) > 12) aim = Math.atan2(w.y - p.y, w.x - p.x);
      if (settings.aimAssist && this.input.isFiring()) {
        // 2.5D assist: while firing with the cursor over a dinosaur's painted body, snap the
        // shot onto its ground position so aiming at the visible torso/head connects. When
        // merely aiming (not firing) the reticle follows the raw cursor and QA can verify it.
        const snapped = this.aimAtDinoUnderCursor(mouse.x, mouse.y);
        if (snapped !== null) aim = snapped;
      }
      aimActive = true;
    } else if (this.input.isKeyFiring() || settings.aimAssist) {
      const target = this.nearestHostile(p.x, p.y, 860);
      if (target) {
        aim = Math.atan2(target.y - p.y, target.x - p.x);
        aimActive = true;
      }
    }
    if (aimActive) p.aim = aim;
    p.aimActive = aimActive || this.input.isFiring();

    // ---- movement ----
    const move = this.input.getMove();
    const moving = Math.hypot(move.x, move.y) > 0.08;
    p.moving = moving;
    let dx = 0;
    let dy = 0;
    let sprinting = false;
    if (p.dodging) {
      p.dodgeT -= dt;
      // Ease-out burst: same total distance, fast launch + decelerating glide (avg speed = PLAYER_DODGE_SPEED).
      const ease = Math.max(0, p.dodgeT / Math.max(0.001, p.dodgeMaxT));
      dx = p.dodgeDx * PLAYER_DODGE_SPEED * 2 * ease * dt;
      dy = p.dodgeDy * PLAYER_DODGE_SPEED * 2 * ease * dt;
      p.dodgeGhostT -= dt;
      if (p.dodgeGhostT <= 0) {
        p.dodgeGhostT = 0.05;
        this.pushGhost();
        this.addEffect('dust', p.x, p.y + 8, { radius: 13, color: '#c4b79e', ttl: 0.34 });
      }
      if (p.dodgeT <= 0) p.dodging = false;
    } else {
      const wantSprint = this.input.isSprinting() && moving && !this.input.isFiring() && p.stamina > 1 && !p.exhausted;
      let speed = PLAYER_BASE_SPEED;
      if (wantSprint) {
        sprinting = true;
        speed = PLAYER_SPRINT_SPEED;
        p.stamina = Math.max(0, p.stamina - SPRINT_COST_PER_SEC * dt);
        if (p.stamina <= 0) p.exhausted = true;
      } else {
        p.stamina = Math.min(STAMINA_MAX, p.stamina + STAMINA_REGEN_PER_SEC * (moving ? 0.65 : 1) * dt);
        if (p.stamina >= 28) p.exhausted = false;
      }
      speed *= p.speedBoostT > 0 ? 1.16 : 1;
      speed *= p.hidden ? 0.82 : 1;
      dx = move.x * speed * dt;
      dy = move.y * speed * dt;
      if (moving) {
        p.facing = Math.atan2(move.y, move.x);
        if (!aimActive) p.aim = p.facing;
        p.stepT -= dt;
        if (p.stepT <= 0) {
          p.stepT = sprinting ? 0.27 : 0.39;
          this.host.audio.playSfx(sfxName('step'), { volume: sprinting ? 0.58 : 0.4, rate: 0.9 + this.rng() * 0.18 });
          this.emitNoise(p.x, p.y, sprinting ? 240 : 120, 'step');
          this.addEffect('dust', p.x - Math.cos(p.facing) * 9, p.y - Math.sin(p.facing) * 9 + 7, {
            radius: sprinting ? 14 : 9, color: sprinting ? '#c6b99f' : '#b6aa93', ttl: sprinting ? 0.42 : 0.3,
          });
          if (sprinting) p.breathT = Math.max(p.breathT, 0.2);
        }
      }
    }
    p.sprinting = sprinting;
    const prevX = p.x;
    const prevY = p.y;
    if (dx || dy) {
      const pos = this.moveWithCollision(p.x, p.y, dx, dy, PLAYER_RADIUS);
      p.x = pos.x;
      p.y = pos.y;
    }
    p.x = clamp(p.x, 28, this.map.width - 28);
    p.y = clamp(p.y, 28, this.map.height - 28);
    p.vx = (p.x - prevX) / Math.max(0.0001, dt);
    p.vy = (p.y - prevY) / Math.max(0.0001, dt);
    {
      const targetBlend = moving || p.dodging ? 1 : 0;
      p.moveBlend += (targetBlend - p.moveBlend) * Math.min(1, dt * (targetBlend > p.moveBlend ? 15 : 10));
    }
    this.markExplored(p.x, p.y, 210);
    // live electric fences also endanger the player once power is restored
    if (this.flagsGet('powerOn') && this.zapPadT <= 0 && p.invulnT <= 0) {
      for (const o of this.map.obstacles) {
        const ob = o as V2Obstacle & { _destroyed?: boolean };
        if (ob._destroyed || !this.isElectricFence(o)) continue;
        const cx = clamp(p.x, o.x, o.x + o.w);
        const cy = clamp(p.y, o.y, o.y + o.h);
        if ((p.x - cx) ** 2 + (p.y - cy) ** 2 < 34 * 34) {
          this.zapPadT = 1.6;
          this.addEffect('shock', cx, cy, { radius: 56, color: '#9fe8ff', ttl: 0.35 });
          this.addEffect('spark', cx, cy, { radius: 24, color: '#c9f4ff', ttl: 0.28 });
          this.host.audio.playSfx(sfxName('zap'), { volume: 0.6 });
          this.damagePlayer(28, 'electric fence');
          break;
        }
      }
    }

    // ---- dodge ----
    if (this.input.consumePress('dodge') && !p.dodging && p.iframesT <= 0 && p.stamina >= 6) {
      let ddx = move.x;
      let ddy = move.y;
      if (Math.hypot(ddx, ddy) < 0.1) {
        ddx = Math.cos(p.aim);
        ddy = Math.sin(p.aim);
      }
      const n = norm(ddx, ddy);
      p.dodging = true;
      p.dodgeT = PLAYER_DODGE_DURATION;
      p.dodgeMaxT = PLAYER_DODGE_DURATION;
      p.dodgeDx = n.x;
      p.dodgeDy = n.y;
      p.dodgeGhostT = 0;
      p.iframesT = PLAYER_DODGE_IFRAMES;
      p.stamina = Math.max(0, p.stamina - 14);
      p.fireCd = Math.max(p.fireCd, 0.16);
      this.host.audio.playSfx(sfxName('dodge'), { volume: 0.72 });
      this.addEffect('dust', p.x, p.y + 8, { radius: 18, color: '#c8bba2', ttl: 0.42 });
      this.addEffect('ring', p.x, p.y, { radius: 26, color: '#cfe8dc', ttl: 0.16 });
    }

    // ---- hidden ----
    const inHide = this.findHideZone();
    p.hidden = inHide && !this.flashOn && !sprinting && !p.dodging && p.noiseT <= 0.2 && p.fireCd <= 0.05;

    // ---- flashlight ----
    if (this.input.consumePress('flashlight')) {
      if (this.flashOn) {
        this.flashOn = false;
        this.host.audio.playSfx(sfxName('ui_click'), { volume: 0.5 });
      } else if (p.battery > 0.5) {
        this.flashOn = true;
        this.host.audio.playSfx(sfxName('ui_click'), { volume: 0.6 });
      } else {
        this.host.ui.toast('手电没电了——找电池或在安全屋补给。', { kind: 'warn' });
      }
    }
    if (this.flashOn) {
      p.battery = Math.max(0, p.battery - FLASHLIGHT_DRAIN_PER_SEC * dt);
      if (p.battery <= 0) {
        this.flashOn = false;
        this.host.ui.toast('手电电量耗尽。', { kind: 'warn' });
      }
    }

    // ---- reload / weapons ----
    if (p.reloading) {
      p.reloadT -= dt;
      if (p.reloadT <= 0) {
        p.reloading = false;
        p.reloadT = 0;
        Eco.finishReload(this.run);
        p.fireCd = Math.max(p.fireCd, 0.12);
        this.host.audio.playSfx(sfxName('shell_drop'), { volume: 0.42 });
      }
    }
    if (this.input.consumePress('switch')) this.cycleWeapon();
    if (this.input.consumePress('slot1')) this.switchToSlot('primary1');
    if (this.input.consumePress('slot2')) this.switchToSlot('primary2');
    if (this.input.consumePress('slot3')) this.switchToSlot('tool');
    if (this.input.consumePress('reload')) this.beginReload();
    const wantFire = this.input.isFiring() || this.input.consumePress('fire');
    if (wantFire) this.tryFire();

    // ---- consumables / skill ----
    if (this.input.consumePress('medkit')) this.useMedkit();
    if (this.input.consumePress('battery')) this.useBattery();
    if (this.input.consumePress('decoy')) this.useDecoyItem();
    if (this.input.consumePress('trap')) this.useTrapItem();
    if (this.input.consumePress('skill')) this.useSkill();

    // ---- passive breath / heartbeat ----
    if (p.breathT > 0 && p.breathT - dt <= 0) {
      p.breathT = 0;
      this.host.audio.playSfx(sfxName('heartbeat'), { volume: 0.22 + (1 - p.stamina / STAMINA_MAX) * 0.2 });
    }
    this.run.stats.damageTaken = this.run.stats.damageTaken;
  }

  /** Ground-plane hit radius (bigger than the old center circles so painted bodies are hittable). */
  private dinoHitRadius(d: DinoRuntime): number {
    switch (d.species) {
      case 'trex': return 148;
      case 'brachiosaurus': return 120;
      case 'triceratops': return 88;
      case 'raptor': return 46;
      case 'dilophosaurus': return 48;
      default: return 42;
    }
  }

  /** Painted sprite dimensions in world units (matches ART_HEIGHT_GUIDE / art aspect). */
  private dinoSpriteDims(species: DinoSpecies): { w: number; h: number } {
    switch (species) {
      case 'trex': return { w: 640, h: 440 };
      case 'raptor': return { w: 274, h: 178 };
      case 'dilophosaurus': return { w: 292, h: 188 };
      case 'gallimimus': return { w: 308, h: 198 };
      case 'brachiosaurus': return { w: 464, h: 560 };
      case 'triceratops': return { w: 371, h: 270 };
      default: return { w: 200, h: 160 };
    }
  }

  /** If the cursor is over a hostile dinosaur's painted body, return the aim angle to it. */
  private aimAtDinoUnderCursor(mx: number, my: number): number | null {
    let m: { scale: number } | null = null;
    try {
      m = this.renderer.getViewMetrics();
    } catch {
      m = null;
    }
    if (!m || !(m.scale > 0)) return null;
    // Never steal a shot explicitly aimed at an explosive barrel.
    try {
      for (const b of this.barrels) {
        if (b.exploded) continue;
        const bp = this.renderer.worldToScreen(b.x, b.y);
        if (Math.hypot(mx - bp.x, my - bp.y) < 34 * m.scale + 16) return null;
      }
    } catch {
      /* ignore */
    }
    let best: DinoRuntime | null = null;
    let bestDist = Infinity;
    for (const d of this.dinos) {
      if (!d.active || d.dead) continue;
      if (d.species === 'gallimimus' || d.species === 'brachiosaurus') continue;
      const dd = dist(d.x, d.y, this.player.x, this.player.y);
      if (dd > 920) continue;
      if (d.species === 'triceratops' && d.aggroT <= 0 && dd > 200) continue;
      const dims = this.dinoSpriteDims(d.species);
      const g = this.renderer.worldToScreen(d.x, d.y);
      const w = dims.w * m.scale;
      const h = dims.h * m.scale;
      const x0 = g.x - w / 2 - 18;
      const x1 = g.x + w / 2 + 18;
      const y0 = g.y - h * 0.9 - 18;
      const y1 = g.y + h * 0.1 + 18;
      if (mx >= x0 && mx <= x1 && my >= y0 && my <= y1) {
        if (dd < bestDist) {
          bestDist = dd;
          best = d;
        }
      }
    }
    if (!best) return null;
    return Math.atan2(best.y - this.player.y, best.x - this.player.x);
  }

  private assistAim(aim: number, maxAngle: number, maxRange: number): number {
    const target = this.nearestHostile(this.player.x, this.player.y, maxRange);
    if (!target) return aim;
    const a = Math.atan2(target.y - this.player.y, target.x - this.player.x);
    if (Math.abs(angleDiff(a, aim)) <= maxAngle) return a;
    return aim;
  }

  private nearestHostile(x: number, y: number, maxRange: number): DinoRuntime | null {
    let best: DinoRuntime | null = null;
    let bd = maxRange;
    for (const d of this.dinos) {
      if (!d.active || d.dead || d.species === 'gallimimus' || d.species === 'brachiosaurus') continue;
      if (d.species === 'triceratops' && d.aggroT <= 0 && dist(d.x, d.y, x, y) > 200) continue;
      const dd = dist(d.x, d.y, x, y);
      if (dd < bd) {
        bd = dd;
        best = d;
      }
    }
    return best;
  }

  private cycleWeapon(): void {
    const w = this.run.weapons;
    const order: WeaponSlotKey[] = ['primary1', 'primary2', 'tool'];
    for (const s of order) {
      if (s === w.active) continue;
      if (s === 'primary1' && !w.primary1) continue;
      if (s === 'primary2' && !w.primary2) continue;
      if (s === 'tool' && !w.tool) continue;
      this.switchToSlot(s);
      return;
    }
  }

  private switchToSlot(slot: WeaponSlotKey): void {
    if (slot === 'primary1' && !this.run.weapons.primary1) return;
    if (slot === 'primary2' && !this.run.weapons.primary2) return;
    if (slot === this.run.weapons.active) return;
    if (this.run.weapons.active === slot) return;
    if (Eco.switchWeapon(this.run, slot)) {
      this.player.reloading = false;
      this.player.reloadT = 0;
      this.player.fireCd = Math.max(this.player.fireCd, 0.16);
      this.host.audio.playSfx(sfxName('ui_click'), { volume: 0.45, rate: 0.9 });
    }
  }

  private beginReload(): void {
    const p = this.player;
    if (p.reloading || p.dodging) return;
    const info = Eco.startReloadInfo(this.run);
    if (!info) {
      this.host.audio.playSfx(sfxName('dry_fire'), { volume: 0.4 });
      return;
    }
    if (!info.needsReserve) {
      if (info.mag < info.magSize) {
        this.host.audio.playSfx(sfxName('dry_fire'), { volume: 0.45 });
        if (info.reserve <= 0) this.host.ui.toast('没有备用弹药了。', { kind: 'warn', durationMs: 1500 });
      }
      return;
    }
    const mult = this.character === 'muldoon' ? 0.85 : 1;
    p.reloading = true;
    p.reloadMax = info.reloadTime * mult;
    p.reloadT = p.reloadMax;
    this.host.audio.playSfx(sfxName('reload'), { volume: 0.62 });
  }

  private tryFire(): void {
    const p = this.player;
    if (p.fireCd > 0 || p.dodging) return;
    const w = this.run.weapons;
    const slot: WeaponSlotKey = w.active;
    if (slot === 'tool') {
      this.meleeAttack();
      return;
    }
    const slotData = slot === 'primary1' ? w.primary1 : w.primary2;
    if (!slotData) return;
    const def = WEAPONS[slotData.id];
    if (p.reloading) return;
    if (slotData.mag <= 0) {
      this.host.audio.playSfx(sfxName('dry_fire'), { volume: 0.5 });
      p.fireCd = 0.22;
      const info = Eco.startReloadInfo(this.run);
      if (info && info.needsReserve) this.beginReload();
      else this.host.ui.toast('弹匣空了，也没有备用弹药。', { kind: 'warn', durationMs: 1600 });
      return;
    }
    if (!Eco.consumeShot(this.run, slot)) return;
    this.run.stats.shotsFired += 1;
    p.fireCd = def.fireInterval;
    p.noiseT = 2.4;
    this.lastShotAt = this.time;
    const originX = p.x + Math.cos(p.aim) * 28;
    const originY = p.y + Math.sin(p.aim) * 28;
    const pellets = def.pellets ?? 1;
    for (let i = 0; i < pellets; i += 1) {
      const spread = def.spread ?? 0.02;
      const ang = p.aim + (this.rng() * 2 - 1) * spread;
      this.projectilesSeq += 1;
      this.projectiles.push({
        id: makeId('pr', this.projectilesSeq), x: originX, y: originY,
        vx: Math.cos(ang) * (def.projectileSpeed ?? 1000), vy: Math.sin(ang) * (def.projectileSpeed ?? 1000),
        life: 0, maxLife: (def.range / (def.projectileSpeed ?? 1000)) + 0.5,
        damage: def.damage, weakMul: def.weakMul, source: 'player', weaponId: def.id,
        pellet: pellets > 1, rangeLeft: def.range, maxRange: def.range,
        tranq: def.id === 'tranq' ? def.tranq : undefined, flare: def.id === 'flare',
        color: def.id === 'tranq' ? '#9fe8ff' : def.id === 'flare' ? '#ff9a4a' : '#ffe1a0',
        fromX: p.x, fromY: p.y, hitRadius: def.id === 'shotgun' ? 7 : 5,
      });
    }
    this.addEffect('muzzle', originX, originY, { radius: def.id === 'shotgun' ? 62 : 44, color: '#ffd27a', ttl: 0.075 });
    this.addEffect('tracer', originX, originY, { x2: originX + Math.cos(p.aim) * 90, y2: originY + Math.sin(p.aim) * 90, ttl: 0.06 });
    // Presentation-only recoil: body/weapon kick + directional camera punch + smoke + ejected shell.
    const kick = def.id === 'shotgun' ? 6.5 : def.id === 'rifle' ? 5.0 : def.id === 'flare' ? 3.6 : def.id === 'tranq' ? 2.6 : 2.2;
    p.recoilT = 0.13;
    p.recoilKick = kick;
    this.kickX -= Math.cos(p.aim) * kick * 0.55;
    this.kickY += Math.sin(p.aim) * kick * 0.55;
    this.addEffect('smoke', originX + Math.cos(p.aim) * 8, originY + Math.sin(p.aim) * 8, { radius: def.id === 'shotgun' ? 24 : 13, color: '#b9b0a0', ttl: 0.34 });
    if (def.id !== 'flare') {
      const side = p.aim + Math.PI / 2;
      this.addEffect('shell', p.x + Math.cos(p.aim) * 18 + Math.cos(side) * 10, p.y + Math.sin(p.aim) * 18 + Math.sin(side) * 10 - 10, {
        radius: def.id === 'shotgun' ? 4.5 : 3.5, color: '#e6b45a', ttl: 0.5,
      });
      window.setTimeout(() => {
        if (this.running && !this.paused) this.host.audio.playSfx(sfxName('shell_drop'), { volume: 0.22, rate: 1.02 + this.rng() * 0.14 });
      }, 240);
    }
    const gunSfx = def.id === 'pistol' ? 'gun_pistol' : def.id === 'shotgun' ? 'gun_shotgun' : def.id === 'rifle' ? 'gun_rifle' : def.id === 'tranq' ? 'gun_tranq' : 'gun_flare';
    this.host.audio.playSfx(sfxName(gunSfx), { volume: def.id === 'rifle' ? 0.82 : 0.7 });
    this.emitNoise(p.x, p.y, def.noise, 'gun');
    this.renderer.shake(def.id === 'shotgun' ? 7 : def.id === 'rifle' ? 6 : def.id === 'flare' ? 4 : 2.2, def.id === 'shotgun' ? 0.2 : def.id === 'rifle' ? 0.14 : 0.1);
    if (def.id === 'flare') {
      this.spawnFlare(originX + Math.cos(p.aim) * 36, originY + Math.sin(p.aim) * 36);
    }
    // auto-reload when empty and reserve exists (after a beat)
    if (slotData.mag === 0) {
      const info = Eco.startReloadInfo(this.run);
      if (info && info.needsReserve) {
        window.setTimeout(() => {
          if (this.running && !this.paused && this.run.weapons.active === slot && !this.player.reloading && this.run.weapons[slot] && this.run.weapons[slot]!.mag === 0) this.beginReload();
        }, 250);
      }
    }
  }

  private meleeAttack(): void {
    const p = this.player;
    const toolId = this.run.weapons.tool;
    const def = TOOLS[toolId];
    const isStun = toolId === 'stun';
    p.fireCd = def.fireInterval;
    p.noiseT = 1.6;
    // Presentation-only swing: melee frame animation + forward lunge + dust + arc ring.
    p.meleeT = 0.24;
    p.meleeLungeT = 0.16;
    p.meleeDx = Math.cos(p.aim);
    p.meleeDy = Math.sin(p.aim);
    this.addEffect('dust', p.x, p.y + 8, { radius: 14, color: '#c4b79e', ttl: 0.32 });
    this.addEffect('ring', p.x + Math.cos(p.aim) * def.range * 0.72, p.y + Math.sin(p.aim) * def.range * 0.72, {
      radius: 22, color: isStun ? '#9fe8ff' : '#ffe1a0', ttl: 0.14,
    });
    this.host.audio.playSfx(sfxName(isStun ? 'zap' : 'hammer'), { volume: 0.62 });
    this.emitNoise(p.x, p.y, def.noise, 'melee');
    this.addEffect('tracer', p.x + Math.cos(p.aim) * 20, p.y + Math.sin(p.aim) * 20, { x2: p.x + Math.cos(p.aim) * (def.range + 16), y2: p.y + Math.sin(p.aim) * (def.range + 16), ttl: 0.07, color: isStun ? '#9fe8ff' : '#ffe1a0' });
    let hitAny = false;
    for (const d of this.dinos) {
      if (!d.active || d.dead) continue;
      const dd = dist(d.x, d.y, p.x, p.y);
      if (dd > def.range + d.radius) continue;
      const a = Math.atan2(d.y - p.y, d.x - p.x);
      if (Math.abs(angleDiff(a, p.aim)) > 1.15) continue;
      hitAny = true;
      let dmg = def.damage * (this.character === 'muldoon' ? 1.15 : 1);
      if (isStun) dmg += 0.2 * def.damage;
      this.damageDino(d, dmg, { weak: false, source: 'melee' });
      if (isStun && !d.dead) {
        d.stunUntil = Math.max(d.stunUntil, this.time + (d.species === 'trex' ? 0.5 : 1.2));
        d.state = 'stunned';
        d.anim = 'hurt';
        this.addEffect('shock', d.x, d.y, { radius: 46, color: '#9fe8ff', ttl: 0.25 });
      }
      const kx = Math.cos(p.aim);
      const ky = Math.sin(p.aim);
      d.x = clamp(d.x + kx * 20, 26, this.map.width - 26);
      d.y = clamp(d.y + ky * 20, 26, this.map.height - 26);
      this.addEffect('blood', d.x, d.y - d.radius * 0.4, { radius: 20, ttl: 0.26 });
      this.addEffect('ring', d.x, d.y, { radius: isStun ? 34 : 26, color: isStun ? '#9fe8ff' : '#ffe1a0', ttl: 0.16 });
    }
    if (hitAny) {
      this.host.audio.playSfx(sfxName('hit_flesh'), { volume: 0.62 });
      this.renderer.shake(isStun ? 2.6 : 4.2, 0.14);
      this.hitStopT = Math.max(this.hitStopT, 0.042);
      this.kickX -= Math.cos(p.aim) * 2.4;
      this.kickY += Math.sin(p.aim) * 2.4;
    }
  }

  private spawnFlare(x: number, y: number): void {
    const cx = clamp(x, 20, this.map.width - 20);
    const cy = clamp(y, 20, this.map.height - 20);
    const id = makeId('flare', ++this.effectsSeq);
    this.timedLights.push({ id, x: cx, y: cy, radius: 320, color: '#ffb45a', intensity: 1, ttl: 12, flicker: 0.15 });
    this.burnZones.push({ id, x: cx, y: cy, radius: 150, until: this.time + 8, tickT: 0.2 });
    this.addEffect('ring', cx, cy, { radius: 120, color: '#ffb45a', ttl: 0.4 });
    this.addEffect('explosion', cx, cy, { radius: 90, color: '#ffb45a', ttl: 0.5 });
    this.host.audio.playSfx(sfxName('flare'), { volume: 0.72 });
    this.emitNoise(cx, cy, 420, 'flare');
  }

  private useMedkit(): void {
    const p = this.player;
    if (p.medkitCd > 0) return;
    if ((this.run.inventory.medkit ?? 0) <= 0) {
      this.host.ui.toast('没有医疗包。', { kind: 'warn', durationMs: 1400 });
      return;
    }
    if (p.hp >= MAX_HP_PLAYER) {
      this.host.ui.toast('生命值已满。', { kind: 'info', durationMs: 1300 });
      return;
    }
    this.run.inventory.medkit -= 1;
    const heal = 45 + (this.character === 'sattler' ? 10 : 0);
    p.hp = Math.min(MAX_HP_PLAYER, p.hp + heal);
    p.medkitCd = 1.1;
    this.host.audio.playSfx(sfxName('pickup_item'), { volume: 0.6 });
    this.host.ui.toast(`使用医疗包：生命 +${Math.round(heal)}`, { kind: 'success', durationMs: 1500 });
  }

  private useBattery(): void {
    const p = this.player;
    if ((this.run.inventory.battery ?? 0) <= 0) {
      this.host.ui.toast('没有备用电池。', { kind: 'warn', durationMs: 1400 });
      return;
    }
    if (p.battery >= 99.5) {
      this.host.ui.toast('手电电量已满。', { kind: 'info', durationMs: 1300 });
      return;
    }
    this.run.inventory.battery -= 1;
    p.battery = Math.min(100, p.battery + BATTERY_RESTORE);
    this.host.audio.playSfx(sfxName('pickup_item'), { volume: 0.55 });
    this.host.ui.toast('更换电池：手电电量 +60%', { kind: 'success', durationMs: 1500 });
  }

  private useDecoyItem(): void {
    if ((this.run.inventory.decoy ?? 0) <= 0) {
      this.host.ui.toast('没有诱饵。', { kind: 'warn', durationMs: 1300 });
      return;
    }
    this.run.inventory.decoy -= 1;
    this.placeDecoy(this.player.aim);
  }

  private useTrapItem(): void {
    if ((this.run.inventory.trap ?? 0) <= 0) {
      this.host.ui.toast('没有捕兽夹。', { kind: 'warn', durationMs: 1300 });
      return;
    }
    this.run.inventory.trap -= 1;
    this.placeTrap('item');
  }

  private placeDecoy(ang: number): void {
    const d = 95;
    const x = clamp(this.player.x + Math.cos(ang) * d, 26, this.map.width - 26);
    const y = clamp(this.player.y + Math.sin(ang) * d, 26, this.map.height - 26);
    this.decoySeq += 1;
    this.decoys.push({ id: makeId('decoy', this.decoySeq), x, y, ttl: 6.5 });
    this.addEffect('ring', x, y, { radius: 46, color: '#ffcf6e', ttl: 0.4 });
    this.host.audio.playSfx(sfxName('skill_malcolm'), { volume: 0.6 });
    this.emitNoise(x, y, 520, 'decoy');
  }

  private placeTrap(owner: 'skill' | 'item'): void {
    this.trapSeq += 1;
    this.traps.push({ id: makeId('trap', this.trapSeq), x: this.player.x + Math.cos(this.player.aim) * 26, y: this.player.y + Math.sin(this.player.aim) * 26, ttl: 60, armed: true, owner });
    this.addEffect('ring', this.player.x, this.player.y, { radius: 34, color: '#ffcf6e', ttl: 0.3 });
    this.host.audio.playSfx(sfxName('trap'), { volume: 0.5 });
  }

  private useSkill(): void {
    if (this.skillCd > 0) return;
    const p = this.player;
    const ch = this.character;
    const def = CHARACTERS[ch];
    this.skillMax = def.skillCooldown;
    const cdScale = 1;
    this.skillCd = def.skillCooldown * cdScale;
    if (ch === 'grant') {
      p.senseT = 6.5;
      this.senseUntil = this.time + 6.5;
      this.host.audio.playSfx(sfxName('skill_grant'), { volume: 0.7 });
      this.addEffect('ring', p.x, p.y, { radius: 180, color: '#8fd6c2', ttl: 0.7 });
      this.addEffect('ring', p.x, p.y, { radius: 360, color: '#8fd6c2', ttl: 0.9 });
      this.host.ui.toast('足迹直觉：附近恐龙与巢穴的位置已被标记。', { kind: 'info', durationMs: 2400 });
    } else if (ch === 'sattler') {
      p.hp = Math.min(MAX_HP_PLAYER, p.hp + 35);
      p.speedBoostT = 3.2;
      p.hurtT = 0;
      this.host.audio.playSfx(sfxName('skill_sattler'), { volume: 0.72 });
      this.addEffect('ring', p.x, p.y, { radius: 90, color: '#9fe6b6', ttl: 0.6 });
      this.host.ui.toast('战地急救：生命 +35，短时间加速。', { kind: 'success', durationMs: 1800 });
    } else if (ch === 'malcolm') {
      this.placeDecoy(p.aim);
      this.host.ui.toast('混沌诱饵：附近的恐龙会被吸引。', { kind: 'info', durationMs: 2000 });
    } else if (ch === 'muldoon') {
      this.placeTrap('skill');
      this.host.ui.toast('猎场陷阱已放置。', { kind: 'info', durationMs: 1800 });
    }
  }

  /* ------------------------------ projectiles ----------------------------- */

  private updateProjectiles(dt: number): void {
    const remaining: ProjectileRuntime[] = [];
    for (const pr of this.projectiles) {
      pr.life += dt;
      const step = Math.hypot(pr.vx, pr.vy) * dt;
      const nx = pr.x + pr.vx * dt;
      const ny = pr.y + pr.vy * dt;
      pr.rangeLeft -= step;
      let hit = false;
      // world bounds
      if (nx < 8 || ny < 8 || nx > this.map.width - 8 || ny > this.map.height - 8 || pr.rangeLeft <= 0 || pr.life > pr.maxLife + 0.4) {
        this.projectileImpact(pr, nx, ny, false);
        hit = true;
      }
      // barrels
      if (!hit && pr.source === 'player') {
        for (const b of this.barrels) {
          if (b.exploded) continue;
          if (dist(nx, ny, b.x, b.y) < 34) {
            this.explodeBarrel(b);
            this.projectileImpact(pr, nx, ny, false);
            hit = true;
            break;
          }
        }
      }
      // obstacles
      if (!hit) {
        for (const o of this.map.obstacles) {
          if ((o as V2Obstacle & { _destroyed?: boolean })._destroyed) continue;
          if (o.kind === 'low') continue;
          if (nx >= o.x - 4 && nx <= o.x + o.w + 4 && ny >= o.y - 4 && ny <= o.y + o.h + 4) {
            if (o.kind === 'destructible') this.breakObstacle(o, pr.source === 'player' ? 'bullet' : 'other');
            this.projectileImpact(pr, nx, ny, false);
            hit = true;
            break;
          }
        }
      }
      // dinos
      if (!hit && pr.source === 'player') {
        for (const d of this.dinos) {
          if (!d.active || d.dead) continue;
          if (dist(nx, ny, d.x, d.y) < this.dinoHitRadius(d) + pr.hitRadius) {
            this.hitDinoWithProjectile(pr, d, nx, ny);
            hit = true;
            break;
          }
        }
      }
      // player
      if (!hit && pr.source === 'dino') {
        if (dist(nx, ny, this.player.x, this.player.y) < PLAYER_RADIUS + pr.hitRadius + 2) {
          this.projectileImpact(pr, nx, ny, true);
          this.damagePlayer(pr.damage, 'dilophosaurus', { slow: pr.slow });
          hit = true;
        }
      }
      pr.x = nx;
      pr.y = ny;
      if (!hit) remaining.push(pr);
    }
    this.projectiles = remaining;
  }

  private projectileImpact(pr: ProjectileRuntime, x: number, y: number, onPlayer: boolean): void {
    if (pr.flare) {
      this.spawnFlare(x, y);
      return;
    }
    if (pr.source === 'player') {
      this.addEffect('tracer', pr.fromX, pr.fromY, { x2: x, y2: y, ttl: 0.07, color: pr.color ?? '#ffe1a0' });
      this.addEffect('spark', x, y, { radius: pr.weaponId === 'shotgun' ? 13 : 9, color: pr.color ?? '#ffe1a0', ttl: 0.18 });
      if (!onPlayer) this.host.audio.playSfx(sfxName('hit'), { volume: 0.22 });
    } else {
      this.addEffect('blood', x, y, { radius: 15, ttl: 0.24, color: '#7fbf3f' });
    }
  }

  private hitDinoWithProjectile(pr: ProjectileRuntime, d: DinoRuntime, hx: number, hy: number): void {
    const def = DINOS[d.species];
    const hitR = this.dinoHitRadius(d);
    // head / weak spot (visual head sits well forward of the ground footprint on big dinos)
    const headFwd = d.species === 'trex' ? 140 : d.species === 'brachiosaurus' ? 105 : d.species === 'triceratops' ? 76 : d.species === 'raptor' ? 38 : d.species === 'dilophosaurus' ? 42 : 34;
    const headRad = d.species === 'trex' ? 84 : d.species === 'brachiosaurus' ? 68 : d.species === 'triceratops' ? 54 : Math.max(20, d.radius * 0.8);
    const headX = d.x + Math.cos(d.facing) * headFwd;
    const headY = d.y + Math.sin(d.facing) * headFwd;
    // Weak points: head/eye area, or a head-on hit into the front of the body (heart/chest).
    const headDist = dist(hx, hy, headX, headY);
    const frontProj = (hx - d.x) * Math.cos(d.facing) + (hy - d.y) * Math.sin(d.facing);
    const weak = headDist < headRad || frontProj > Math.max(8, hitR * 0.12);
    let dmg = pr.damage;
    if (pr.pellet) {
      const trav = pr.maxRange - pr.rangeLeft;
      dmg *= 1 - 0.62 * clamp01(trav / pr.maxRange);
    }
    if (weak) dmg *= pr.weakMul;
    if (this.character === 'muldoon') dmg *= 1.15;
    if (this.character === 'grant' && weak) dmg *= 1.15;
    if (pr.weaponId === 'flare') dmg *= 0.8;
    this.addEffect('tracer', pr.fromX, pr.fromY, { x2: hx, y2: hy, ttl: 0.07, color: pr.color ?? '#ffe1a0' });
    this.addEffect('blood', hx, hy, { radius: weak ? 26 : 18, ttl: 0.28 });
    this.addEffect('spark', hx, hy, { radius: 10, color: '#ffd9a0', ttl: 0.16 });
    this.host.audio.playSfx(sfxName('hit_flesh'), { volume: weak ? 0.7 : 0.55, rate: weak ? 0.9 : 1.05 });
    this.run.stats.shotsHit += 1;
    if (weak) {
      this.addEffect('ring', hx, hy, { radius: 26, color: '#ffd27a', ttl: 0.22 });
    }
    if (pr.tranq) {
      d.sedation += pr.tranq + (weak ? 10 : 0);
      if (d.sedation >= def.sedateAt && !d.dead) {
        d.sedation = 0;
        d.sedatedUntil = this.time + def.sedateTime;
        d.state = 'sedated';
        d.anim = 'idle';
        d.windupT = 0;
        this.host.ui.toast(`${def.name}被麻醉制服（${Math.round(def.sedateTime)} 秒）。`, { kind: 'success', durationMs: 2200 });
        this.addEffect('ring', d.x, d.y, { radius: 60, color: '#9fe8ff', ttl: 0.5 });
        this.host.audio.playSfx(sfxName('tranq'), { volume: 0.5 });
        this.recordKillEvent(d, true);
        return;
      }
      this.damageDino(d, dmg, { weak, source: 'tranq', silent: true });
      return;
    }
    this.damageDino(d, dmg, { weak, source: pr.weaponId ?? 'gun' });
  }

  private damageDino(d: DinoRuntime, amount: number, opts: { weak: boolean; source: string; silent?: boolean }): void {
    if (d.dead || !d.active) return;
    d.hp = Math.max(0, d.hp - amount);
    d.hitFlash = 0.16;
    d.flinch = Math.min(1, d.flinch + (opts.weak ? 1 : 0.55));
    // Presentation-only impact weight; silent sources (fence/burn/tranq) stay clean.
    if (!opts.silent && opts.source !== 'tranq' && opts.source !== 'fence') {
      if (opts.weak) this.hitStopT = Math.max(this.hitStopT, d.species === 'trex' ? 0.036 : 0.03);
    }
    d.aggroT = Math.max(d.aggroT, 7.5);
    d.lastSeenT = this.time;
    d.lastSeenX = this.player.x;
    d.lastSeenY = this.player.y;
    if (d.state === 'idle' || d.state === 'patrol' || d.state === 'wander' || d.state === 'flee') {
      d.state = 'alert';
      d.stateT = 0.35;
      d.anim = 'hurt';
      d.animT = 0;
    }
    if (!opts.silent) {
      if (d.species === 'trex') {
        if (d.hp > 0) this.host.audio.playSfx(sfxName('roar_trex'), { volume: 0.58, rate: 1.08 });
      } else {
        this.host.audio.playSfx(sfxName('dino_hurt'), { volume: 0.5, rate: 0.9 + this.rng() * 0.2 });
      }
    }
    if (d.hp <= 0) {
      this.killDino(d);
      return;
    }
    if (d.species !== 'trex' && d.species !== 'triceratops' && d.species !== 'brachiosaurus' && d.hp / d.maxHp < 0.32) {
      d.fleeT = 4.5;
    }
    if (d.species === 'trex' && d.hp / d.maxHp < 0.45) {
      // enraged: faster, more frequent roars; handled in updateDinos via hp ratio
    }
    // pack alert
    if (d.group) this.alertPack(d);
  }

  private alertPack(source: DinoRuntime): void {
    for (const d of this.dinos) {
      if (d === source || d.dead || !d.active) continue;
      if (d.group !== source.group) continue;
      if (dist(d.x, d.y, source.x, source.y) > 620) continue;
      if (d.state === 'idle' || d.state === 'patrol' || d.state === 'wander') {
        d.state = 'alert';
        d.stateT = 0.28;
        d.anim = 'roar';
        d.animT = 0;
      }
      d.aggroT = Math.max(d.aggroT, 6);
      d.lastSeenT = this.time;
      d.lastSeenX = source.lastSeenX;
      d.lastSeenY = source.lastSeenY;
    }
  }

  private recordKillEvent(d: DinoRuntime, nonLethal: boolean): void {
    void nonLethal;
    this.triggerQuestEvent({ type: 'kill', target: d.species });
  }

  private killDino(d: DinoRuntime): void {
    if (d.dead) return;
    d.dead = true;
    d.hp = 0;
    d.state = 'dead';
    d.anim = 'death';
    d.animT = 0;
    d.windupT = 0;
    d.corpseT = 0;
    d.flinch = 0;
    d.lungeVis = 0;
    d.turnVis = 0;
    const big = d.species === 'trex' || d.species === 'triceratops' || d.species === 'brachiosaurus';
    this.hitStopT = Math.max(this.hitStopT, d.species === 'trex' ? 0.065 : 0.04);
    if (d.species === 'trex') this.slowMoT = Math.max(this.slowMoT, 0.34);
    else if (d.species === 'triceratops' || d.species === 'brachiosaurus') this.slowMoT = Math.max(this.slowMoT, 0.16);
    this.addEffect('dust', d.x, d.y + 12, { radius: big ? 46 : 20, color: '#b9ac92', ttl: big ? 0.8 : 0.45 });
    if (big) {
      window.setTimeout(() => {
        if (this.running && !this.paused) this.host.audio.playSfx(sfxName('body_fall'), { volume: d.species === 'trex' ? 0.82 : 0.55, rate: d.species === 'trex' ? 0.72 : 0.95 });
      }, 260);
      if (d.species === 'trex') {
        this.addEffect('dust', d.x - 34, d.y + 26, { radius: 42, color: '#a99c84', ttl: 0.9 });
        this.addEffect('dust', d.x + 38, d.y + 18, { radius: 38, color: '#b9ac92', ttl: 0.85 });
        this.kickX += (this.rng() - 0.5) * 6;
        this.kickY += 3;
      }
    }
    this.run.kills[d.species] = (this.run.kills[d.species] ?? 0) + 1;
    this.run.totalKills += 1;
    this.decals.push({
      id: makeId('blood', ++this.effectsSeq), x: d.x + (this.rng() - 0.5) * d.radius * 0.5,
      y: d.y + d.radius * 0.2, r: Math.min(90, 22 + d.radius * 0.6), kind: 'blood', alpha: 0.62,
    });
    if (this.decals.length > 36) this.decals.splice(0, this.decals.length - 36);
    this.host.audio.playSfx(sfxName('dino_death'), { volume: d.species === 'trex' ? 0.9 : 0.62, rate: d.species === 'trex' ? 0.72 : 0.92 + this.rng() * 0.16 });
    this.addEffect('blood', d.x, d.y, { radius: d.species === 'trex' ? 60 : 26, ttl: 0.55 });
    this.renderer.shake(d.species === 'trex' ? 9 : 3, d.species === 'trex' ? 0.55 : 0.18);
    if (d.species === 'trex') {
      this.run.trexKilled = true;
      this.run.flags.trex_killed = true;
      this.host.ui.toast('霸王龙倒下了。', { kind: 'success', durationMs: 3200 });
      this.addEffect('explosion', d.x, d.y, { radius: 150, color: '#d8a06a', ttl: 0.8 });
      this.decals.push({ id: makeId('blood', ++this.effectsSeq), x: d.x, y: d.y + 20, r: 150, kind: 'blood', alpha: 0.6 });
      // reward drop
      this.pickups.push({
        id: makeId('drop', ++this.effectsSeq), x: d.x + 40, y: d.y + 30, kind: 'supplies',
        label: '霸王龙掉落的物资', icon: 'item:medkit', radius: 44,
        items: { medkit: 1, battery: 1 },
      });
      this.host.audio.playSfx(sfxName('personal_done'), { volume: 0.7 });
    } else {
      this.host.ui.toast(`${DINOS[d.species].name}倒地。`, { kind: 'info', durationMs: 1400 });
    }
    this.recordKillEvent(d, false);
    this.spawnBloodDecalAt(d.x, d.y, d.radius);
  }

  private spawnBloodDecalAt(x: number, y: number, radius: number): void {
    this.decals.push({ id: makeId('blood', ++this.effectsSeq), x: x + (this.rng() - 0.5) * 20, y: y + 8, r: radius * 0.7, kind: 'blood', alpha: 0.5 });
  }

  private explodeBarrel(b: BarrelRuntime): void {
    if (b.exploded) return;
    b.exploded = true;
    if (!this.hiddenProps.includes(b.propIndex)) this.hiddenProps.push(b.propIndex);
    const R = 180;
    this.addEffect('explosion', b.x, b.y, { radius: R, color: '#ffb45a', ttl: 0.7 });
    this.addEffect('ring', b.x, b.y, { radius: R, color: '#ffd27a', ttl: 0.45 });
    this.addEffect('smoke', b.x, b.y, { radius: R * 0.8, color: '#6b6f6a', ttl: 1.6 });
    this.timedLights.push({ id: makeId('boom', ++this.effectsSeq), x: b.x, y: b.y, radius: 360, color: '#ffb45a', intensity: 1, ttl: 1.2, flicker: 0.3 });
    this.decals.push({ id: makeId('scorch', ++this.effectsSeq), x: b.x, y: b.y, r: 110, kind: 'scorch', alpha: 0.62 });
    this.host.audio.playSfx(sfxName('explosion'), { volume: 0.92 });
    this.renderer.shake(14, 0.55);
    this.emitNoise(b.x, b.y, 900, 'explosion');
    for (const d of [...this.dinos]) {
      if (!d.active || d.dead) continue;
      const dd = dist(d.x, d.y, b.x, b.y);
      if (dd < R + d.radius) {
        const dmg = d.species === 'trex' ? 165 : 130;
        this.damageDino(d, dmg, { weak: false, source: 'explosion' });
        if (!d.dead) {
          d.stunUntil = Math.max(d.stunUntil, this.time + (d.species === 'trex' ? 1.0 : 1.6));
        }
      }
    }
    const pd = dist(this.player.x, this.player.y, b.x, b.y);
    if (pd < R * 0.72) this.damagePlayer(pd < 80 ? 62 : 38, 'explosion');
    for (const o of this.map.obstacles) {
      const ob = o as V2Obstacle & { _destroyed?: boolean };
      if (ob._destroyed || ob.kind !== 'destructible') continue;
      const cx = ob.x + ob.w / 2;
      const cy = ob.y + ob.h / 2;
      if (Math.hypot(cx - b.x, cy - b.y) < R) this.breakObstacle(ob, 'explosion');
    }
    // chain barrels
    for (const other of this.barrels) {
      if (!other.exploded && dist(other.x, other.y, b.x, b.y) < 150) {
        window.setTimeout(() => {
          if (this.running) this.explodeBarrel(other);
        }, 160);
      }
    }
  }

  private damagePlayer(amount: number, cause: string, opts: { slow?: boolean } = {}): void {
    const p = this.player;
    if (this.godMode || p.iframesT > 0 || p.invulnT > 0 || this.ended) return;
    if (this.character === 'malcolm' && this.rng() < 0.15) {
      this.host.ui.toast('混沌理论：你堪堪避开了致命一击。', { kind: 'info', durationMs: 1500 });
      this.addEffect('ring', p.x, p.y, { radius: 40, color: '#ffcf6e', ttl: 0.3 });
      return;
    }
    let dmg = amount;
    p.hp = Math.max(0, p.hp - dmg);
    p.hitFlash = 0.3;
    p.hurtT = 0.6;
    p.invulnT = 0.45;
    p.noiseT = Math.max(p.noiseT, 1.4);
    this.hurtValue = Math.min(1, this.hurtValue + 0.45 + dmg / 90);
    this.host.audio.playSfx(sfxName('hurt'), { volume: 0.72 });
    this.host.audio.playSfx(sfxName('hit_flesh'), { volume: 0.5 });
    this.renderer.shake(Math.min(12, 4 + dmg * 0.16), 0.28);
    this.kickX += (this.rng() - 0.5) * 5;
    this.kickY += 2.4;
    this.addEffect('blood', p.x, p.y, { radius: 22, ttl: 0.28 });
    if (opts.slow) p.speedBoostT = Math.min(p.speedBoostT, 0);
    this.run.stats.damageTaken += dmg;
    if (p.hp <= 0) {
      this.handleDeath(cause);
    }
  }

  private handleDeath(cause: string): void {
    if (this.ended) return;
    this.run.stats.deaths += 1;
    this.lastDamageCause = cause;
    this.clearRadio();
    if (this.difficulty === 'survival' && this.run.syringes > 0) {
      this.run.syringes -= 1;
      const sh = this.nearestSafehouse(this.player.x, this.player.y);
      const rx = sh ? (sh.doorX ?? sh.x) : this.map.entry.x;
      const ry = sh ? (sh.doorY ?? sh.y) : this.map.entry.y;
      this.player.x = rx;
      this.player.y = ry;
      // Base 80 revive HP; Sattler's passive +10; Medical L2 adds +15 (capped at 100).
      const reviveHp = 80 + (this.character === 'sattler' ? 10 : 0) + Eco.medicalReviveBonus(this.run);
      this.player.hp = Math.max(1, Math.min(MAX_HP_PLAYER, reviveHp));
      this.player.stamina = STAMINA_MAX;
      this.player.invulnT = 2.4;
      this.player.iframesT = 2.4;
      this.player.dodging = false;
      this.player.reloading = false;
      this.player.reloadT = 0;
      this.player.hurtT = 0;
      this.player.recoilT = 0;
      this.player.meleeT = 0;
      this.player.meleeLungeT = 0;
      this.player.moveBlend = 0;
      this.player.vx = 0;
      this.player.vy = 0;
      this.hurtValue = 0;
      this.hitStopT = 0;
      this.slowMoT = 0;
      this.kickX = 0;
      this.kickY = 0;
      this.ghosts = [];
      this.projectiles = [];
      for (const d of this.dinos) {
        if (d.dead) continue;
        d.aggroT = 0;
        d.lastSeenT = 0;
        d.state = d.behavior === 'patrol' ? 'patrol' : 'idle';
        d.anim = 'idle';
        d.animT = 0;
        d.windupT = 0;
        if (d.behavior === 'boss' || d.behavior === 'hunt') {
          d.x = d.homeX;
          d.y = d.homeY;
        }
      }
      this.player.x = clamp(this.player.x, 26, this.map.width - 26);
      this.player.y = clamp(this.player.y, 26, this.map.height - 26);
      this.renderer.flashScreen('#c8321e', 0.42, 0.5);
      this.host.audio.playSfx(sfxName('heartbeat'), { volume: 0.7 });
      this.host.ui.toast(`应急针生效：你在${sh?.name ?? '安全屋'}醒来（剩余 ${this.run.syringes}/${this.run.syringeCap}）。`, { kind: 'warn', durationMs: 3600 });
      this.banner = { title: '应急针生效', detail: `在${sh?.name ?? '安全屋'}醒来`, kind: 'danger', until: this.time + 3.2 };
      this.markExplored(this.player.x, this.player.y, 260);
      this.host.saveRun(this.run, 'safehouse');
      return;
    }
    // Failure (hardcore or no syringes left)
    this.ended = true;
    this.running = false;
    this.hitStopT = 0;
    this.slowMoT = 0;
    this.kickX = 0;
    this.kickY = 0;
    this.ghosts = [];
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.input.setEnabled(false);
    this.input.reset();
    this.host.audio.stopVoice();
    this.host.audio.playSfx(sfxName('fail'), { volume: 0.85 });
    this.host.ui.setHud(this.buildHud());
    this.host.onRunFailed(this.run, cause);
  }

  /* ------------------------- collision / navigation ----------------------- */

  private flagsGet<T = boolean | number | string>(key: string, fallback?: T): T {
    const v = this.run.flags?.[key];
    return (v === undefined ? fallback : v) as T;
  }
  private flagsSet(key: string, value: boolean | number | string): void {
    if (!this.run.flags) this.run.flags = {};
    this.run.flags[key] = value;
  }

  private pointBlocked(x: number, y: number, r: number): boolean {
    for (const o of this.map.obstacles) {
      const ob = o as V2Obstacle & { _destroyed?: boolean };
      if (ob._destroyed || ob.kind === 'low') continue;
      const cx = clamp(x, o.x, o.x + o.w);
      const cy = clamp(y, o.y, o.y + o.h);
      if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) return true;
    }
    return false;
  }

  private moveWithCollision(x: number, y: number, dx: number, dy: number, r: number): { x: number; y: number } {
    let nx = clamp(x + dx, 26, this.map.width - 26);
    let ny = clamp(y + dy, 26, this.map.height - 26);
    for (let iter = 0; iter < 3; iter += 1) {
      for (const o of this.map.obstacles) {
        const ob = o as V2Obstacle & { _destroyed?: boolean };
        if (ob._destroyed) continue;
        const cx = clamp(nx, o.x, o.x + o.w);
        const cy = clamp(ny, o.y, o.y + o.h);
        const ddx = nx - cx;
        const ddy = ny - cy;
        const d2 = ddx * ddx + ddy * ddy;
        if (d2 < r * r) {
          if (d2 > 1e-5) {
            const d = Math.sqrt(d2);
            const push = r - d + 0.6;
            nx += (ddx / d) * push;
            ny += (ddy / d) * push;
          } else {
            const left = nx - o.x;
            const right = o.x + o.w - nx;
            const top = ny - o.y;
            const bottom = o.y + o.h - ny;
            const m = Math.min(left, right, top, bottom);
            if (m === left) nx = o.x - r - 0.6;
            else if (m === right) nx = o.x + o.w + r + 0.6;
            else if (m === top) ny = o.y - r - 0.6;
            else ny = o.y + o.h + r + 0.6;
          }
        }
      }
    }
    return { x: clamp(nx, 26, this.map.width - 26), y: clamp(ny, 26, this.map.height - 26) };
  }

  private hasLOS(ax: number, ay: number, bx: number, by: number): boolean {
    const d = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.ceil(d / 22));
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      for (const o of this.map.obstacles) {
        const ob = o as V2Obstacle & { _destroyed?: boolean };
        if (ob._destroyed || ob.kind === 'low' || ob.sight === false) continue;
        if (x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h) return false;
      }
    }
    return true;
  }

  /** Physical line of sight: fences/cover block movement & melee even when they do not block sight. */
  private hasPhysicalLOS(ax: number, ay: number, bx: number, by: number, dino?: DinoRuntime): boolean {
    const d = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.ceil(d / 22));
    const smash = !!dino && (dino.species === 'trex' || dino.species === 'raptor');
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      for (const o of this.map.obstacles) {
        const ob = o as V2Obstacle & { _destroyed?: boolean };
        if (ob._destroyed || ob.kind === 'low') continue;
        if (smash && (ob.kind === 'destructible' || (ob.tag ?? '').includes('breakable'))) continue;
        if (x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h) return false;
      }
    }
    return true;
  }

  /** Lightweight A* over an 80-unit grid. T-Rex may route through destructibles. */
  private findPath(sx: number, sy: number, tx: number, ty: number, dino: DinoRuntime): Array<{ x: number; y: number }> {
    const CELL = 80;
    const cols = Math.ceil(this.map.width / CELL);
    const rows = Math.ceil(this.map.height / CELL);
    const toCell = (x: number, y: number) => ({
      cx: clamp(Math.floor(x / CELL), 0, cols - 1),
      cy: clamp(Math.floor(y / CELL), 0, rows - 1),
    });
    const s = toCell(sx, sy);
    const t = toCell(tx, ty);
    const r = Math.max(20, dino.radius * 0.42);
    const cache = new Map<number, boolean>();
    const cellBlocked = (cx: number, cy: number): boolean => {
      const key = cy * cols + cx;
      const hit = cache.get(key);
      if (hit !== undefined) return hit;
      const x = cx * CELL + CELL / 2;
      const y = cy * CELL + CELL / 2;
      let blocked = false;
      for (const o of this.map.obstacles) {
        const ob = o as V2Obstacle & { _destroyed?: boolean };
        if (ob._destroyed) continue;
        if (ob.kind === 'low') continue;
        const destructible = ob.kind === 'destructible' || (ob.tag ?? '').includes('breakable');
        if (destructible && (dino.species === 'trex' || dino.species === 'raptor')) continue;
        const px = clamp(x, o.x, o.x + o.w);
        const py = clamp(y, o.y, o.y + o.h);
        if ((x - px) ** 2 + (y - py) ** 2 < r * r) {
          blocked = true;
          break;
        }
      }
      cache.set(key, blocked);
      return blocked;
    };
    const idx = (cx: number, cy: number) => cy * cols + cx;
    const open: Array<{ cx: number; cy: number; g: number; f: number; key: number }> = [];
    const gScore = new Map<number, number>();
    const came = new Map<number, number>();
    const startKey = idx(s.cx, s.cy);
    const targetKey = idx(t.cx, t.cy);
    gScore.set(startKey, 0);
    open.push({ cx: s.cx, cy: s.cy, g: 0, f: Math.hypot(t.cx - s.cx, t.cy - s.cy), key: startKey });
    let expanded = 0;
    let found = false;
    while (open.length && expanded < 3200) {
      let bi = 0;
      for (let i = 1; i < open.length; i += 1) if (open[i].f < open[bi].f) bi = i;
      const cur = open.splice(bi, 1)[0];
      expanded += 1;
      if (cur.key === targetKey) {
        found = true;
        break;
      }
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
      for (const [dx, dy] of dirs) {
        const nx = cur.cx + dx;
        const ny = cur.cy + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        if (cellBlocked(nx, ny) && idx(nx, ny) !== targetKey) continue;
        const stepCost = dx && dy ? 1.414 : 1;
        const g = cur.g + stepCost;
        const key = idx(nx, ny);
        if (g >= (gScore.get(key) ?? Infinity)) continue;
        gScore.set(key, g);
        came.set(key, cur.key);
        open.push({ cx: nx, cy: ny, g, f: g + Math.hypot(t.cx - nx, t.cy - ny) * 1.05, key });
      }
    }
    if (!found) return [];
    const path: Array<{ x: number; y: number }> = [];
    let k: number | undefined = targetKey;
    let guard = 0;
    while (k !== undefined && k !== startKey && guard < 500) {
      guard += 1;
      const cx = k % cols;
      const cy = Math.floor(k / cols);
      path.push({ x: cx * CELL + CELL / 2, y: cy * CELL + CELL / 2 });
      k = came.get(k);
    }
    path.reverse();
    return path;
  }

  private isElectricFence(o: V2Obstacle): boolean {
    if (o.kind !== 'fence') return false;
    const tag = (o.tag ?? '').toLowerCase();
    return tag === '' || tag.includes('electric') || tag.includes('live') || tag.includes('shock');
  }

  private breakObstacle(ob: V2Obstacle & { _destroyed?: boolean }, cause: string): void {
    if (ob._destroyed) return;
    ob._destroyed = true;
    const cx = ob.x + ob.w / 2;
    const cy = ob.y + ob.h / 2;
    this.addEffect('smoke', cx, cy, { radius: Math.max(34, Math.min(70, Math.max(ob.w, ob.h) * 0.5)), color: '#8e948c', ttl: 0.9 });
    this.addEffect('spark', cx, cy, { radius: 24, color: '#ffd9a0', ttl: 0.25 });
    this.host.audio.playSfx(sfxName(cause === 'bullet' ? 'wood_break' : 'splinter'), { volume: 0.6 });
    this.emitNoise(cx, cy, 280, 'break');
    this.run.flags[`broken:${ob.tag ?? 'cover'}`] = true;
  }

  private breakNearbyCover(d: DinoRuntime): void {
    if (d.breakCd > 0 || (d.species !== 'trex' && d.species !== 'raptor')) return;
    const reach = d.radius + (d.species === 'trex' ? 62 : 34);
    for (const o of this.map.obstacles) {
      const ob = o as V2Obstacle & { _destroyed?: boolean };
      if (ob._destroyed || ob.kind === 'low') continue;
      const breakable = ob.kind === 'destructible' || ((ob.tag ?? '').includes('breakable') && d.species === 'trex');
      if (!breakable) continue;
      const cx = clamp(d.x, ob.x, ob.x + ob.w);
      const cy = clamp(d.y, ob.y, ob.y + ob.h);
      if ((d.x - cx) ** 2 + (d.y - cy) ** 2 < reach * reach) {
        this.breakObstacle(ob, 'smash');
        d.breakCd = d.species === 'trex' ? 0.65 : 0.45;
        this.renderer.shake(d.species === 'trex' ? 4 : 1.8, 0.18);
        return;
      }
    }
  }

  /* ------------------------------- world build ---------------------------- */

  private buildWorld(): void {
    const m = this.map;
    this.dinos = [];
    this.pickups = [];
    this.barrels = [];
    this.interactables = [];
    this.decals = [];
    this.effects = [];
    this.traps = [];
    this.decoys = [];
    this.projectiles = [];
    this.radioQueue = [];
    this.radioActive = false;
    this.timedLights = [];
    this.burnZones = [];
    this.hiddenProps = [];
    this.noises = [];
    this.pendingChapterEnd = null;
    this.banner = null;
    this.eventDinoIds.clear();
    this.baseOpen = false;
    this.currentSafehouseId = null;
    this.ended = false;
    this.senseUntil = 0;
    this.skillCd = 0;
    const runtimeFlags = this.run.flags ?? (this.run.flags = {});
    if (this.run.mainStep < 1) this.run.mainStep = 1;
    if (this.run.mainStep > MAIN_STEPS[this.run.chapter].length) this.run.mainStep = MAIN_STEPS[this.run.chapter].length;
    if (!this.run.phase || !PHASE_INFO[this.run.phase]) {
      this.run.phase = this.run.chapter === 1 ? 'day' : this.run.chapter === 2 ? 'night' : 'predawn';
    }
    this.phase = this.run.phase;
    this.player.x = clamp(this.run.player.x || m.entry.x, 28, m.width - 28);
    this.player.y = clamp(this.run.player.y || m.entry.y, 28, m.height - 28);
    this.player.facing = this.run.player.facing ?? m.entry.facing ?? 0;
    this.player.aim = this.player.facing;
    this.player.hp = this.run.player.hp > 0 ? this.run.player.hp : MAX_HP_PLAYER;
    this.player.stamina = this.run.player.stamina > 0 ? this.run.player.stamina : STAMINA_MAX;
    this.player.battery = this.run.player.battery ?? 100;
    this.flashOn = !!this.run.player.flashlightOn;
    if (this.run.player.x === 0 && this.run.player.y === 0) {
      this.player.x = m.entry.x;
      this.player.y = m.entry.y;
      this.run.player.x = this.player.x;
      this.run.player.y = this.player.y;
    }
    if (this.pointBlocked(this.player.x, this.player.y, PLAYER_RADIUS)) {
      const sh = this.nearestSafehouse(this.player.x, this.player.y, true);
      this.player.x = sh ? (sh.doorX ?? sh.x) : m.entry.x;
      this.player.y = sh ? (sh.doorY ?? sh.y) : m.entry.y;
    }
    this.exploredCols = Math.ceil(m.width / EXPLORE_CELL);
    this.exploredRows = Math.ceil(m.height / EXPLORE_CELL);
    this.exploredBits = decodeBits(this.run.explored || '', this.exploredCols * this.exploredRows);
    this.markExplored(this.player.x, this.player.y, 280);

    // barrels belong to specific prop entries (explosive_barrel).
    m.props.forEach((p, i) => {
      if (p.key === 'explosive_barrel') {
        this.barrels.push({ id: `barrel:${i}`, propIndex: i, x: p.x, y: p.y - 12, exploded: false });
      }
    });

    // caches → pickups
    for (const c of m.caches) {
      const pk: PickupRuntime = {
        id: `cache:${c.id}`, x: c.x, y: c.y, kind: c.kind === 'weapon' ? 'weapon' : c.kind === 'ammo' ? 'ammo' : c.kind === 'material' ? 'material' : 'supplies',
        weapon: c.weapon, ammo: c.ammo, ammoAmount: c.ammoAmount, material: c.material, materialAmount: c.materialAmount,
        items: c.items, label: c.label ?? '', radius: c.kind === 'weapon' ? WEAPON_PICK_RANGE : AUTO_PICK_RANGE, icon: '',
      };
      if (c.kind === 'weapon' && c.weapon) {
        const def = c.weapon === 'stun' ? TOOLS.stun : WEAPONS[c.weapon];
        pk.label = `拾取 ${def?.name ?? c.weapon}`;
        pk.icon = def?.icon ?? 'weapon:pistol';
        pk.radius = WEAPON_PICK_RANGE;
      } else if (c.kind === 'ammo' && c.ammo) {
        pk.label = `${AMMO[c.ammo].name} ×${c.ammoAmount ?? 6}`;
        pk.icon = AMMO[c.ammo].icon;
        pk.radius = AUTO_PICK_RANGE;
      } else if (c.kind === 'material' && c.material) {
        pk.label = `${MATERIALS[c.material].name} ×${c.materialAmount ?? 1}`;
        pk.icon = MATERIALS[c.material].icon;
        pk.radius = AUTO_PICK_RANGE;
      } else {
        const parts: string[] = [];
        if (c.items) {
          for (const [k, v] of Object.entries(c.items)) {
            if (!v) continue;
            parts.push(`${(CONSUMABLES as Record<string, { name: string }>)[k]?.name ?? k} ×${v}`);
          }
        }
        pk.label = parts.join('、') || '补给';
        pk.icon = 'item:medkit';
        pk.radius = AUTO_PICK_RANGE;
      }
      this.pickups.push(pk);
    }

    // spawns → dinos
    for (const s of m.spawns) {
      this.addDino(s.species, s.x, s.y, {
        id: s.id, behavior: s.behavior, group: s.group, phases: s.phases, requires: s.requires,
        waypoints: s.waypoints, radius: s.radius,
      });
    }
    // interactables from map + safehouses + npcs
    for (const it of m.interactables) {
      if (it.markerOnly || it.kind === 'poi') continue;
      let kind: InteractRuntime['kind'] = 'main';
      let baseId = it.id;
      if (it.id.startsWith('archive:')) kind = 'archive';
      else if (it.id.startsWith('log:')) kind = 'log';
      else if (it.id.startsWith('node:')) kind = 'node';
      else if (it.id.startsWith('sq:')) kind = 'quest';
      else if (it.id.startsWith('main:')) kind = 'main';
      else kind = 'main';
      let used = false;
      let active = true;
      if (kind === 'archive') used = this.run.archives.includes(baseId.slice('archive:'.length));
      if (kind === 'log') used = this.run.logs.includes(baseId);
      if (kind === 'node') used = this.run.nodes.includes(baseId);
      if (kind === 'node') {
        const nodeChar = baseId.split(':')[1];
        if (nodeChar !== this.character) active = false;
      }
      this.interactables.push({
        id: baseId, x: it.x, y: it.y, radius: it.radius ?? 92, kind, label: it.label ?? '', prompt: it.prompt ?? '', active, used,
      });
    }
    for (const sh of m.safehouses) {
      this.interactables.push({
        id: `safehouse:${sh.id}`, x: sh.doorX ?? sh.x, y: sh.doorY ?? sh.y, radius: sh.radius ?? 92,
        kind: 'safehouse', label: sh.name, prompt: `进入安全屋：${sh.name}`, active: true, used: false, data: sh,
      });
    }
    for (const n of m.npcs) {
      this.interactables.push({
        id: `npc:${n.id}`, x: n.x, y: n.y, radius: 86, kind: 'npc',
        label: this.content.npcs[n.id]?.name ?? n.id, prompt: `与${this.content.npcs[n.id]?.name ?? n.id}交谈`, active: true, used: false,
      });
    }
    for (const id of Object.keys(this.run.npcs ?? {})) {
      for (const it of this.interactables) {
        if (it.id === `npc:${id}`) {
          const st = this.run.npcs[id as NpcId]?.status;
          if (st === 'left' || st === 'missing') it.active = false;
        }
      }
    }
    // ensure events timer
    if (this.run.events.nextAt === undefined) this.run.events.nextAt = 34 + Math.floor(this.rng() * 16);
    if (!this.run.events.done) this.run.events.done = [];
    if (!this.run.events.resolved) this.run.events.resolved = [];
    // phase-dependent dino activation + fallback boss
    this.activatePhaseDinos();
    this.ensureBoss();
    // NPC positions: ahai stays at lure; move to dock after brawl begins (if anchor exists)
    if (this.run.chapter === 3 && this.flagsGet('lureOn') && this.map.anchors?.['ahai-dock']) {
      const a = this.map.anchors['ahai-dock'];
      const ahai = this.interactables.find((x) => x.id === 'npc:ahai');
      if (ahai) {
        ahai.x = a.x;
        ahai.y = a.y;
      }
      for (const n of m.npcs) {
        if (n.id === 'ahai') {
          n.x = a.x;
          n.y = a.y;
        }
      }
    }
    this.run.player.x = this.player.x;
    this.run.player.y = this.player.y;
    this.run.player.facing = this.player.facing;
    this.persist('chapter', true);
  }

  private addDino(
    species: DinoSpecies,
    x: number,
    y: number,
    opts: {
      id?: string; behavior?: DinoRuntime['behavior']; group?: string; phases?: TimePhase[];
      requires?: string; waypoints?: Array<{ x: number; y: number }>; radius?: number;
      transient?: boolean; eventId?: string; hpMul?: number;
    } = {},
  ): DinoRuntime {
    const def = DINOS[species];
    const behavior = opts.behavior ?? (def.boss ? 'boss' : species === 'raptor' || species === 'dilophosaurus' ? 'hunt' : 'ambient');
    const hp = Math.round(def.hp * (opts.hpMul ?? 1));
    const d: DinoRuntime = {
      id: opts.id ?? makeId(`dino-${species}-`, this.dinos.length + 1),
      species, x, y, facing: this.rng() * Math.PI * 2, hp, maxHp: hp,
      state: behavior === 'patrol' ? 'patrol' : 'idle', stateT: 0, anim: 'idle', animT: 0,
      behavior, homeX: x, homeY: y, radius: def.radius, group: opts.group,
      phases: opts.phases, requires: opts.requires, waypoints: opts.waypoints,
      waypointIdx: 0, active: false, dead: false, corpseT: 0, sedation: 0, sedatedUntil: 0, stunUntil: 0,
      attackCd: 0, windupT: 0, windupKind: null, hitFlash: 0, aggroT: 0, lastSeenT: 0,
      lastSeenX: x, lastSeenY: y, path: [], pathIdx: 0, pathCd: 0,
      transient: !!opts.transient, eventId: opts.eventId, zapCd: 0, slowT: 0, roarT: 0, stepT: 0,
      alerted: false, introRoar: false, dropDone: false, fleeT: 0, idleT: this.rng() * 1.4,
      wanderX: x, wanderY: y, breakCd: 0, roarAnimT: 0, roarCd: 3 + this.rng() * 3,
      turnVis: 0, lungeVis: 0, lungeDx: 0, lungeDy: 0, lungeDist: 0, flinch: 0,
    };
    this.dinos.push(d);
    return d;
  }

  private dinoPhaseActive(d: DinoRuntime): boolean {
    if (d.phases && !d.phases.includes(this.phase)) return false;
    if (d.requires && !this.run.flags[d.requires]) return false;
    return true;
  }

  private activatePhaseDinos(): void {
    for (const d of this.dinos) {
      if (d.dead || d.transient) continue;
      d.active = this.dinoPhaseActive(d);
    }
    this.ensureBoss();
  }

  private ensureBoss(): void {
    const needBoss = (this.run.chapter === 1 && this.phase === 'night') || (this.run.chapter === 2 && this.phase === 'night') || (this.run.chapter === 3 && (this.phase === 'dawn' || this.phase === 'predawn'));
    if (!needBoss) return;
    const existing = this.dinos.find((d) => d.species === 'trex' && !d.dead);
    if (existing) {
      if (this.dinoPhaseActive(existing)) existing.active = true;
      return;
    }
    const a = this.map.anchors?.['paddock'] ?? this.map.anchors?.['arena'] ?? this.map.anchors?.['courtyard'];
    const bx = a ? a.x : this.map.width * 0.6;
    const by = a ? a.y : this.map.height * 0.45;
    const d = this.addDino('trex', clamp(bx, 120, this.map.width - 120), clamp(by, 120, this.map.height - 120), {
      id: `ch${this.run.chapter}-trex-fallback`, behavior: 'boss', phases: [this.phase],
    });
    d.active = true;
  }

  private nearestSafehouse(x: number, y: number, includeUndiscovered = false): V2Safehouse | null {
    void includeUndiscovered;
    let best: V2Safehouse | null = null;
    let bd = Infinity;
    for (const s of this.map.safehouses) {
      const d = dist(x, y, s.doorX ?? s.x, s.doorY ?? s.y);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }

  private markExplored(x: number, y: number, radius: number): void {
    const c = EXPLORE_CELL;
    const minX = Math.max(0, Math.floor((x - radius) / c));
    const maxX = Math.min(this.exploredCols - 1, Math.floor((x + radius) / c));
    const minY = Math.max(0, Math.floor((y - radius) / c));
    const maxY = Math.min(this.exploredRows - 1, Math.floor((y + radius) / c));
    for (let cy = minY; cy <= maxY; cy += 1) {
      for (let cx = minX; cx <= maxX; cx += 1) {
        const wx = cx * c + c / 2;
        const wy = cy * c + c / 2;
        if (dist(wx, wy, x, y) <= radius + c * 0.5) this.exploredBits.add(cy * this.exploredCols + cx);
      }
    }
  }

  private updateDiscovery(): void {
    const p = this.player;
    const add = (id: string) => {
      if (id && !this.run.discovered.includes(id)) this.run.discovered.push(id);
    };
    add(`objective:${MAIN_STEPS[this.run.chapter]?.[this.run.mainStep - 1]?.id ?? ''}`);
    for (const s of this.map.safehouses) add(`safehouse:${s.id}`);
    for (const n of this.map.npcs) if (dist(n.x, n.y, p.x, p.y) < 460) add(`npc:${n.id}`);
    for (const it of this.map.interactables) {
      if (it.markerOnly) {
        if (dist(it.x, it.y, p.x, p.y) < 460) add(it.id);
        continue;
      }
      if (dist(it.x, it.y, p.x, p.y) < 440) add(it.id);
    }
    for (const c of this.map.caches) {
      if (dist(c.x, c.y, p.x, p.y) < 360) add(`cache:${c.id}`);
    }
    for (const n of this.map.nests) {
      if (dist(n.x, n.y, p.x, p.y) < 520 || this.time < this.senseUntil) add(`nest:${n.id}`);
    }
    const radioLvl = Prog.radioIntelLevel(this.run);
    if (radioLvl >= 2) {
      for (const c of this.map.caches) if (dist(c.x, c.y, p.x, p.y) < 1500) add(`cache:${c.id}`);
      for (const n of this.map.nests) add(`nest:${n.id}`);
    }
    if (Prog.lightsNestMarkers(this.run)) {
      for (const n of this.map.nests) if (dist(n.x, n.y, p.x, p.y) < 1300) add(`nest:${n.id}`);
    }
  }

  /* ------------------------------- dino AI -------------------------------- */

  private detectPlayer(d: DinoRuntime): boolean {
    const p = this.player;
    const def = DINOS[d.species];
    const dd = dist(d.x, d.y, p.x, p.y);
    if (dd > 1150) return false;
    const night = this.phase === 'night' || this.phase === 'predawn';
    let sight = def.sight * (night ? 0.72 : this.phase === 'dusk' ? 0.88 : 1);
    if (p.hidden) sight *= 0.28;
    if (this.flashOn) sight *= 1.24;
    if (p.dodging) sight *= 0.7;
    if (dd < 72 && !p.hidden) return true;
    if (dd < sight && this.hasLOS(d.x, d.y, p.x, p.y)) {
      if (dd < 225) return true;
      const a = Math.atan2(p.y - d.y, p.x - d.x);
      return Math.abs(angleDiff(a, d.facing)) < 1.5;
    }
    if (d.species === 'trex') {
      const noiseSight = this.rainNow > 0.65 ? 0.55 : 1;
      if (dd < 900 * noiseSight && this.time - this.lastShotAt < 9) return true;
      if (this.flagsGet('lureOn') && dd < 950) return true;
    }
    return false;
  }

  private updateDinos(dt: number): void {
    const p = this.player;
    for (const d of this.dinos) {
      if (!d.active && !d.dead) continue;
      if (!d.dead) {
        if (d.phases && !d.phases.includes(this.phase) && !d.transient) {
          d.active = false;
          continue;
        }
      }
      d.animT += dt;
      d.attackCd = Math.max(0, d.attackCd - dt);
      d.hitFlash = Math.max(0, d.hitFlash - dt * 4);
      d.zapCd = Math.max(0, d.zapCd - dt);
      d.slowT = Math.max(0, d.slowT - dt);
      d.breakCd = Math.max(0, d.breakCd - dt);
      d.stateT = Math.max(0, d.stateT - dt);
      d.flinch = Math.max(0, d.flinch - dt * 5.5);
      if (d.dead) {
        d.corpseT += dt;
        d.anim = 'death';
        continue;
      }
      if (d.sedatedUntil > this.time) {
        d.state = 'sedated';
        d.anim = 'idle';
        d.animT = 0;
        d.windupT = 0;
        continue;
      }
      if (d.stunUntil > this.time) {
        d.state = 'stunned';
        d.anim = 'hurt';
        d.windupT = 0;
        continue;
      }
      // wake from sedation/stun
      if (d.state === 'sedated' || d.state === 'stunned') {
        d.state = 'alert';
        d.stateT = 0.3;
        d.aggroT = Math.max(d.aggroT, 4);
        d.lastSeenX = p.x;
        d.lastSeenY = p.y;
        d.lastSeenT = this.time;
        d.anim = 'idle';
      }
      const def = DINOS[d.species];
      const prevFacing = d.facing;
      const dd = dist(d.x, d.y, p.x, p.y);
      d.aggroT = Math.max(0, d.aggroT - dt * (d.state === 'chase' || d.state === 'attack' ? 1 : 2.2));
      // lure sources (decoys then flare zones)
      let lure: { x: number; y: number } | null = null;
      for (const dec of this.decoys) {
        if (dec.ttl > 0 && dist(d.x, d.y, dec.x, dec.y) < (d.species === 'trex' ? 720 : 840)) {
          lure = { x: dec.x, y: dec.y };
          break;
        }
      }
      if (!lure) {
        for (const z of this.burnZones) {
          if (z.until > this.time && dist(d.x, d.y, z.x, z.y) < (d.species === 'trex' ? 620 : 680)) {
            lure = { x: z.x, y: z.y };
            break;
          }
        }
      }
      const isSkittish = d.species === 'gallimimus';
      const isAmbient = d.species === 'brachiosaurus' || d.species === 'triceratops' || isSkittish;
      // sensing
      let sensedAt: { x: number; y: number } | null = null;
      if (lure) sensedAt = lure;
      else if (!isSkittish && this.detectPlayer(d)) sensedAt = { x: p.x, y: p.y };
      else if (d.species === 'triceratops' && dd < 135) sensedAt = { x: p.x, y: p.y };
      else if (isSkittish && (dd < 250 || d.aggroT > 0)) sensedAt = { x: p.x, y: p.y };
      // noises (guns / explosions / melee / steps)
      if (!sensedAt) {
        for (const n of this.noises) {
          if (n.kind === 'step' && dd > 260) continue;
          const hear = def.hearing * (this.rainNow > 0.6 ? 0.82 : 1) * (n.kind === 'step' ? 0.7 : 1);
          if (dist(d.x, d.y, n.x, n.y) < Math.min(hear, n.radius * 1.4)) {
            sensedAt = { x: n.x, y: n.y };
            break;
          }
        }
      }
      if (sensedAt) {
        const wasAggro = d.aggroT > 0;
        d.lastSeenX = sensedAt.x;
        d.lastSeenY = sensedAt.y;
        d.lastSeenT = this.time;
        d.aggroT = Math.max(d.aggroT, d.species === 'trex' ? 8.5 : 6.5);
        if (!wasAggro && (d.state === 'idle' || d.state === 'patrol' || d.state === 'wander')) {
          d.state = 'alert';
          d.stateT = d.species === 'trex' ? 0.55 : 0.3;
          d.anim = d.species === 'trex' || d.species === 'raptor' ? 'roar' : 'idle';
          d.animT = 0;
          if (d.species === 'trex') {
            this.host.audio.playSfx(sfxName('roar_trex'), { volume: 0.8 });
            this.renderer.shake(8, 0.5);
            this.kickX += (this.rng() - 0.5) * 4;
            this.kickY += 2;
            this.addEffect('dust', d.x + Math.cos(d.facing) * 26, d.y + Math.sin(d.facing) * 26 + 10, { radius: 26, color: '#b3a68d', ttl: 0.65 });
            this.dangerValue = Math.max(this.dangerValue, 0.7);
          } else if (d.species === 'raptor') {
            this.host.audio.playSfx(sfxName('roar_raptor'), { volume: 0.55 });
          } else if (d.species === 'dilophosaurus') {
            this.host.audio.playSfx(sfxName('bark_dilo'), { volume: 0.5 });
          }
          if (d.group) this.alertPack(d);
        }
      }
      // low hp flee / gallimimus flee
      if (d.fleeT > 0) d.fleeT = Math.max(0, d.fleeT - dt);
      const fleeing = isSkittish || (d.fleeT > 0 && d.species !== 'trex' && d.species !== 'triceratops' && d.species !== 'brachiosaurus');
      const enraged = d.species === 'trex' && d.hp / d.maxHp < 0.45;
      let moveX = 0;
      let moveY = 0;
      let speed = def.speed;
      let desiredAnim: DinoRuntime['anim'] = 'idle';
      // windup resolution
      if (d.windupT > 0) {
        d.windupT -= dt;
        d.anim = 'attack';
        if (d.windupT <= 0) {
          this.resolveDinoAttack(d);
        }
      }
      if (d.windupT <= 0) {
        if (fleeing) {
          const away = norm(d.x - (d.lastSeenX || p.x), d.y - (d.lastSeenY || p.y));
          const dir = away.x || away.y ? away : norm(d.x - p.x, d.y - p.y);
          moveX = dir.x * def.chaseSpeed * 0.9;
          moveY = dir.y * def.chaseSpeed * 0.9;
          desiredAnim = 'run';
          d.state = 'flee';
          if (isSkittish && dd > 720 && d.aggroT <= 0) d.fleeT = 0;
          if (d.species !== 'gallimimus' && d.fleeT <= 0) d.state = 'idle';
        } else if (d.aggroT > 0 && (d.lastSeenT > 0 || lure)) {
          // chase last seen / lure / player
          const tx = d.lastSeenX;
          const ty = d.lastSeenY;
          const toT = dist(d.x, d.y, tx, ty);
          const sees = this.hasPhysicalLOS(d.x, d.y, tx, ty, d);
          d.state = 'chase';
          // attack?
          const attackRange = d.species === 'dilophosaurus' ? 250 : def.attackRange;
          const distPlayer = dd;
          let inAttackPos = false;
          if (d.species === 'dilophosaurus') inAttackPos = dd > 110 && dd < attackRange + 30 && this.hasPhysicalLOS(d.x, d.y, p.x, p.y, d);
          else inAttackPos = dd < attackRange + PLAYER_RADIUS * 0.5 && this.hasPhysicalLOS(d.x, d.y, p.x, p.y, d);
          const facingTarget = !lure && dd < attackRange + 80;
          if (inAttackPos && d.attackCd <= 0) {
            // Slightly longer, readable telegraph (T-Rex 0.58→0.66, raptor 0.34→0.40); hit rules unchanged.
            d.windupT = d.species === 'trex' ? 0.66 : d.species === 'raptor' ? 0.4 : d.species === 'dilophosaurus' ? 0.48 : 0.34;
            d.windupKind = d.species === 'dilophosaurus' ? 'spit' : 'melee';
            d.anim = 'attack';
            d.animT = 0;
            d.facing = Math.atan2(p.y - d.y, p.x - d.x);
            // Presentation-only lunge vector (never moves the gameplay hitbox or position).
            const ldx = p.x - d.x;
            const ldy = p.y - d.y;
            const ln = Math.hypot(ldx, ldy) || 1;
            d.lungeDx = ldx / ln;
            d.lungeDy = ldy / ln;
            d.lungeDist = d.species === 'trex' ? 30 : d.species === 'triceratops' ? 24 : d.species === 'brachiosaurus' ? 16 : d.species === 'dilophosaurus' ? -8 : d.species === 'raptor' ? 18 : 10;
            d.lungeVis = 0;
            d.attackCd = d.species === 'trex' ? 1.75 : def.attackInterval;
            if (d.species === 'trex') this.host.audio.playSfx(sfxName('roar_trex'), { volume: 0.62, rate: 1.12 });
            else if (d.species === 'raptor') this.host.audio.playSfx(sfxName('roar_raptor'), { volume: 0.45, rate: 1.12 });
            else this.host.audio.playSfx(sfxName('bark_dilo'), { volume: 0.5 });
          } else if (d.windupT <= 0) {
            let targetX = tx;
            let targetY = ty;
            if (facingTarget) {
              targetX = p.x;
              targetY = p.y;
            }
            const stopDist = d.species === 'trex' ? 128 : d.species === 'triceratops' ? 102 : d.species === 'brachiosaurus' ? 132 : 68;
            const shouldClose = facingTarget ? dd > stopDist : toT > 14;
            if (d.species === 'dilophosaurus' && dd < 125 && !lure) {
              // keep distance
              const away = norm(d.x - p.x, d.y - p.y);
              moveX = away.x * def.chaseSpeed * 0.78;
              moveY = away.y * def.chaseSpeed * 0.78;
              desiredAnim = 'walk';
            } else if (shouldClose) {
              const chaseSpeed = def.chaseSpeed * (enraged ? 1.12 : 1) * (d.species === 'trex' && d.roarAnimT > 0 ? 0.22 : 1);
              const dir = norm(targetX - d.x, targetY - d.y);
              // path when physically blocked (fences, walls, water) — route around
              if (!sees && toT > 70) {
                d.pathCd -= dt;
                if (d.pathCd <= 0 || d.path.length === 0) {
                  d.pathCd = 0.55;
                  d.path = this.findPath(d.x, d.y, targetX, targetY, d);
                  d.pathIdx = 0;
                }
                if (d.path.length) {
                  let wp = d.path[d.pathIdx];
                  while (wp && dist(d.x, d.y, wp.x, wp.y) < 38 && d.pathIdx < d.path.length - 1) {
                    d.pathIdx += 1;
                    wp = d.path[d.pathIdx];
                  }
                  if (wp) {
                    const pd = norm(wp.x - d.x, wp.y - d.y);
                    moveX = pd.x * chaseSpeed;
                    moveY = pd.y * chaseSpeed;
                  }
                } else {
                  moveX = dir.x * chaseSpeed;
                  moveY = dir.y * chaseSpeed;
                }
              } else {
                moveX = dir.x * chaseSpeed;
                moveY = dir.y * chaseSpeed;
              }
              desiredAnim = 'run';
              d.facing = Math.atan2(moveY || (targetY - d.y), moveX || (targetX - d.x));
            }
            if (d.species === 'trex') {
              // enrage roar + footsteps
              d.roarCd -= dt;
              if (d.roarCd <= 0 && d.roarAnimT <= 0) {
                d.roarCd = enraged ? 5.2 : 7.2;
                d.roarAnimT = 0.85;
                this.host.audio.playSfx(sfxName('roar_trex'), { volume: 0.82, rate: enraged ? 1.04 : 0.96 });
                this.renderer.shake(11, 0.55);
                this.kickX += (this.rng() - 0.5) * 5;
                this.kickY += 2.4;
                this.addEffect('dust', d.x + Math.cos(d.facing) * 28, d.y + Math.sin(d.facing) * 28 + 10, { radius: 30, color: '#b3a68d', ttl: 0.7 });
                this.dangerValue = 1;
              }
              if (d.roarAnimT > 0) {
                d.roarAnimT -= dt;
                desiredAnim = 'roar';
              }
              if (d.stepT <= 0 && dd < 480) {
                d.stepT = 0.56;
                this.renderer.shake(clamp(5.5 - dd / 120, 1.2, 4.6), 0.16);
                this.host.audio.playSfx(sfxName('step'), { volume: 0.52, rate: 0.52 });
                this.addEffect('dust', d.x + Math.cos(d.facing) * 24, d.y + Math.sin(d.facing) * 24 + 9, {
                  radius: clamp(26 - dd / 70, 12, 28), color: '#b6a98f', ttl: 0.62,
                });
                if (dd < 380) {
                  this.kickX += (this.rng() - 0.5) * 2.2;
                  this.kickY += 1.2;
                }
              }
              d.stepT = Math.max(0, d.stepT - dt);
            }
          }
        } else {
          // ambient / patrol / return
          if (d.state === 'alert' && d.stateT > 0) {
            desiredAnim = d.anim === 'roar' ? 'roar' : 'idle';
            d.facing = Math.atan2(d.lastSeenY - d.y, d.lastSeenX - d.x);
          } else {
            const wp = d.waypoints?.[d.waypointIdx % Math.max(1, d.waypoints.length)];
            if (d.waypoints && d.waypoints.length && wp) {
              const dx = wp.x - d.x;
              const dy = wp.y - d.y;
              if (Math.hypot(dx, dy) < 42) {
                d.waypointIdx = (d.waypointIdx + 1) % d.waypoints.length;
              } else {
                const dir = norm(dx, dy);
                moveX = dir.x * def.speed * 0.8;
                moveY = dir.y * def.speed * 0.8;
                desiredAnim = 'walk';
                d.facing = Math.atan2(dy, dx);
              }
            } else if (d.behavior === 'boss' || d.behavior === 'hunt' || d.behavior === 'ambient') {
              d.idleT -= dt;
              if (d.idleT <= 0) {
                d.idleT = 2.4 + this.rng() * 3.6;
                d.wanderX = clamp(d.homeX + (this.rng() - 0.5) * (d.radius ?? 220), 60, this.map.width - 60);
                d.wanderY = clamp(d.homeY + (this.rng() - 0.5) * (d.radius ?? 220), 60, this.map.height - 60);
              }
              const dx = d.wanderX - d.x;
              const dy = d.wanderY - d.y;
              if (Math.hypot(dx, dy) > 34) {
                const dir = norm(dx, dy);
                moveX = dir.x * def.speed * 0.6;
                moveY = dir.y * def.speed * 0.6;
                desiredAnim = 'walk';
                d.facing = Math.atan2(dy, dx);
              }
            }
          }
        }
      } else {
        desiredAnim = 'attack';
        d.facing = Math.atan2(p.y - d.y, p.x - d.x);
      }
      // breaking cover while chasing
      if ((d.species === 'trex' || d.species === 'raptor') && d.aggroT > 0 && (moveX || moveY)) {
        this.breakNearbyCover(d);
      }
      // apply slow near safehouse (barricade L2)
      let slowMul = 1;
      const slowAmt = Prog.dinoSlowAt(this.run, d.x, d.y, this.map.safehouses);
      if (slowAmt > 0) slowMul = Math.min(slowMul, 1 - slowAmt);
      if (d.slowT > 0) slowMul = Math.min(slowMul, 0.7);
      if (d.species === 'trex' && this.flagsGet('lureOn')) slowMul *= 0.85;
      if (moveX || moveY) {
        const len = Math.hypot(moveX, moveY) || 1;
        const sp = Math.min(len, speed * 1.2) * slowMul;
        const dx = (moveX / len) * sp * dt;
        const dy = (moveY / len) * sp * dt;
        const before = { x: d.x, y: d.y };
        const moved = this.moveWithCollision(d.x, d.y, dx, dy, d.radius * 0.72);
        d.x = moved.x;
        d.y = moved.y;
        if (Math.hypot(d.x - before.x, d.y - before.y) < 0.05 && (d.species === 'trex' || d.species === 'raptor')) {
          // blocked: smash nearby cover if any
          this.breakNearbyCover(d);
        }
        if (!d.facing) d.facing = Math.atan2(dy, dx);
        if (d.state === 'chase' && (d.species === 'raptor' || d.species === 'dilophosaurus')) {
          d.stepT -= dt;
          if (d.stepT <= 0) {
            d.stepT = d.species === 'raptor' ? 0.2 : 0.28;
            this.addEffect('dust', d.x - Math.cos(d.facing) * 10, d.y - Math.sin(d.facing) * 10 + 6, { radius: d.species === 'raptor' ? 8 : 9, color: '#b0a48c', ttl: 0.32 });
          }
        }
      }
      // electric fence hazard (live after power restored / lure breaker)
      if (this.flagsGet('powerOn')) {
        for (const o of this.map.obstacles) {
          const ob = o as V2Obstacle & { _destroyed?: boolean };
          if (ob._destroyed || !this.isElectricFence(o)) continue;
          const cx = clamp(d.x, o.x, o.x + o.w);
          const cy = clamp(d.y, o.y, o.y + o.h);
          if ((d.x - cx) ** 2 + (d.y - cy) ** 2 < (d.radius * 0.55 + 18) ** 2 && d.zapCd <= 0) {
            d.zapCd = 2.4;
            this.addEffect('shock', cx, cy, { radius: 70, color: '#9fe8ff', ttl: 0.35 });
            this.addEffect('spark', cx, cy, { radius: 30, color: '#c9f4ff', ttl: 0.3 });
            this.host.audio.playSfx(sfxName('zap'), { volume: 0.72, rate: 1.05 });
            this.damageDino(d, d.species === 'trex' ? 175 : 130, { weak: false, source: 'fence', silent: true });
            if (!d.dead) d.stunUntil = Math.max(d.stunUntil, this.time + (d.species === 'trex' ? 1.3 : 1.8));
            break;
          }
        }
      }
      // presentation-only lunge progress + turn-rate smoothing (facing is the only gameplay-facing value, and hit rules are unchanged)
      if (d.windupKind === 'spit' && d.windupT > 0) {
        d.lungeVis = Math.min(1, d.lungeVis + dt / 0.3);
      } else if (d.windupT > 0) {
        d.lungeVis = Math.min(1, d.lungeVis + dt / (d.species === 'trex' ? 0.44 : d.species === 'raptor' ? 0.28 : 0.3));
      } else {
        d.lungeVis = Math.max(0, d.lungeVis - dt * 6.5);
      }
      {
        const desiredFacing = d.facing;
        const baseRate = d.species === 'trex' ? 1.9 : d.species === 'triceratops' ? 2.4 : d.species === 'brachiosaurus' ? 1.2 : d.species === 'raptor' ? 5.6 : d.species === 'dilophosaurus' ? 4.6 : 5.2;
        const rate = d.windupT > 0 || d.state === 'attack' ? baseRate * 4.2 : baseRate;
        const df = angleDiff(desiredFacing, prevFacing);
        if (Math.abs(df) > 0.0005) {
          const turnStep = clamp(df, -rate * dt, rate * dt);
          d.facing = prevFacing + turnStep;
          const targetLean = clamp((turnStep / Math.max(0.001, dt)) * 0.04, -0.1, 0.1);
          d.turnVis += (targetLean - d.turnVis) * Math.min(1, dt * 12);
        } else {
          d.turnVis += (0 - d.turnVis) * Math.min(1, dt * 9);
        }
      }
      // animation selection
      if (d.windupT > 0) d.anim = 'attack';
      else if (d.state === 'alert' && d.anim === 'roar') d.anim = 'roar';
      else if (d.fleeT > 0 && desiredAnim !== 'run') d.anim = 'limp';
      else if (desiredAnim !== 'idle') d.anim = desiredAnim;
      else if (d.anim === 'hurt' || d.anim === 'attack') {
        // Hold the attack pose through the lunge follow-through/recovery, then settle to idle.
        if (d.animT > 0.45 && d.lungeVis < 0.22) d.anim = 'idle';
      } else if (d.roarAnimT > 0) d.anim = 'roar';
      else d.anim = 'idle';
      if (d.anim !== 'attack' && d.anim !== 'hurt' && d.anim !== 'roar') d.animT += 0;
      // danger accumulation
      if (d.aggroT > 0 && !isAmbient && dd < 720) {
        const level = clamp01(1 - dd / 720) * (d.species === 'trex' ? 1.15 : 0.8);
        this.dangerValue = Math.max(this.dangerValue, level);
      }
    }
    // clean transient dead after a while
    this.dinos = this.dinos.filter((d) => awaitKeepDino(d, this.time));
  }

  private resolveDinoAttack(d: DinoRuntime): void {
    const p = this.player;
    const def = DINOS[d.species];
    d.windupT = 0;
    d.state = 'chase';
    if (d.windupKind === 'spit') {
      const ang = Math.atan2(p.y - d.y, p.x - d.x);
      this.projectilesSeq += 1;
      this.projectiles.push({
        id: makeId('spit', this.projectilesSeq), x: d.x + Math.cos(ang) * 24, y: d.y + Math.sin(ang) * 24,
        vx: Math.cos(ang) * 520, vy: Math.sin(ang) * 520, life: 0, maxLife: 1.5,
        damage: def.damage, weakMul: 1, source: 'dino', rangeLeft: 420, maxRange: 420,
        color: '#9bd45a', fromX: d.x, fromY: d.y, hitRadius: 9, slow: true,
      });
      this.host.audio.playSfx(sfxName('spit'), { volume: 0.55 });
      this.emitNoise(d.x, d.y, 260, 'spit');
      return;
    }
    const dd = dist(d.x, d.y, p.x, p.y);
    const reach = d.species === 'trex' ? 175 : d.species === 'triceratops' ? 130 : d.species === 'brachiosaurus' ? 160 : 92;
    if (dd < reach && this.hasLOS(d.x, d.y, p.x, p.y)) {
      this.damagePlayer(def.damage, d.species);
      if (d.species === 'trex') {
        this.renderer.shake(13, 0.45);
        this.host.audio.playSfx(sfxName('splinter'), { volume: 0.6 });
        // T-Rex stomp can break nearby cover
        for (const o of this.map.obstacles) {
          const ob = o as V2Obstacle & { _destroyed?: boolean };
          if (ob._destroyed || ob.kind !== 'destructible') continue;
          const cx = clamp(p.x, ob.x, ob.x + ob.w);
          const cy = clamp(p.y, ob.y, ob.y + ob.h);
          if (Math.hypot(cx - p.x, cy - p.y) < 110) this.breakObstacle(ob, 'smash');
        }
      }
    } else {
      this.addEffect('spark', d.x + Math.cos(d.facing) * d.radius, d.y + Math.sin(d.facing) * d.radius, { radius: 20, color: '#d8c8a8', ttl: 0.2 });
    }
  }

  private updateTrapsAndDecoys(dt: number): void {
    for (const t of this.traps) {
      t.ttl -= dt;
      if (t.armed) {
        for (const d of this.dinos) {
          if (!d.active || d.dead || d.sedatedUntil > this.time) continue;
          if (dist(d.x, d.y, t.x, t.y) < 52 + d.radius * 0.5) {
            t.armed = false;
            t.ttl = 0;
            this.addEffect('ring', t.x, t.y, { radius: 70, color: '#ffd27a', ttl: 0.4 });
            this.addEffect('spark', t.x, t.y, { radius: 28, color: '#ffe1a0', ttl: 0.25 });
            this.host.audio.playSfx(sfxName('trap'), { volume: 0.8 });
            this.renderer.shake(4, 0.2);
            this.damageDino(d, d.species === 'trex' ? 90 : 65, { weak: false, source: 'trap' });
            if (!d.dead) {
              d.stunUntil = Math.max(d.stunUntil, this.time + (d.species === 'trex' ? 1.4 : 3));
              d.state = 'stunned';
            }
            break;
          }
        }
      }
    }
    this.traps = this.traps.filter((t) => t.ttl > 0);
    for (const dec of this.decoys) dec.ttl -= dt;
    this.decoys = this.decoys.filter((d) => d.ttl > 0);
  }

  private nearestSafehouseDist(x: number, y: number): { name: string; d: number } | null {
    let best: V2Safehouse | null = null;
    let bd = Infinity;
    for (const s of this.map.safehouses) {
      const d = dist(x, y, s.doorX ?? s.x, s.doorY ?? s.y);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best ? { name: best.name, d: bd } : null;
  }

  /* --------------------------- pickups & prompts -------------------------- */

  private applyNonWeaponPickup(pk: PickupRuntime): void {
    if (pk.kind === 'weapon') return;
    const res = Eco.applyPickup(this.run, {
      id: pk.id, kind: pk.kind, ammo: pk.ammo, ammoAmount: pk.ammoAmount,
      material: pk.material, materialAmount: pk.materialAmount, items: pk.items,
    });
    if (res && res.added) {
      this.host.ui.toast(`获得：${pk.label}`, { kind: 'pickup', durationMs: 1600 });
      const sfx = pk.kind === 'ammo' ? 'pickup_ammo' : 'pickup_item';
      this.host.audio.playSfx(sfxName(sfx), { volume: 0.5 });
      this.pickups = this.pickups.filter((x) => x.id !== pk.id);
      this.persist('safehouse', true);
    }
  }

  private updatePickups(dt: number): void {
    void dt;
    const p = this.player;
    for (const pk of [...this.pickups]) {
      if (pk.kind === 'weapon') continue;
      if (pk.expireAt && this.time > pk.expireAt) {
        this.pickups = this.pickups.filter((x) => x.id !== pk.id);
        continue;
      }
      if (dist(pk.x, pk.y, p.x, p.y) <= pk.radius) this.applyNonWeaponPickup(pk);
    }
    // weapon prompt handled in updateInteractables
    for (const pk of this.pickups) {
      if (pk.kind !== 'weapon') continue;
      if (pk.expireAt && this.time > pk.expireAt) this.pickups = this.pickups.filter((x) => x.id !== pk.id);
    }
  }

  private currentMainStep() {
    const steps = MAIN_STEPS[this.run.chapter] ?? [];
    return steps[this.run.mainStep - 1] ?? null;
  }

  private currentMainTarget(): { x: number; y: number } | null {
    const step = this.currentMainStep();
    if (!step) return null;
    const it = this.map.interactables.find((x) => x.id === step.id);
    return it ? { x: it.x, y: it.y } : null;
  }

  private promptForRuntime(rt: InteractRuntime): { active: boolean; text: string } {
    const content = this.content;
    const id = rt.id;
    if (rt.used) return { active: false, text: '' };
    if (rt.kind === 'archive') {
      const aid = id.slice('archive:'.length);
      if (this.run.archives.includes(aid)) return { active: false, text: '' };
      const a = content.archives.find((x) => x.id === aid);
      return { active: !!a, text: a ? `阅读档案：${a.title}` : '阅读档案' };
    }
    if (rt.kind === 'log') {
      if (this.run.logs.includes(id)) return { active: false, text: '' };
      const l = content.logs.find((x) => x.id === id);
      return { active: !!l, text: l ? `查看日志：${l.title}` : '查看日志' };
    }
    if (rt.kind === 'node') {
      if (this.run.nodes.includes(id)) return { active: false, text: '' };
      const nodeChar = id.split(':')[1];
      if (nodeChar !== this.character) return { active: false, text: '' };
      const n = content.nodes.find((x) => x.id === id);
      return { active: !!n, text: n?.prompt ?? '调查' };
    }
    if (rt.kind === 'main') {
      const cur = this.currentMainStep();
      if (!cur || cur.id !== id) return { active: false, text: '' };
      return { active: true, text: rt.prompt || cur.title };
    }
    if (rt.kind === 'quest') {
      for (const q of content.sideQuests) {
        if (q.chapter !== this.run.chapter) continue;
        const st = this.run.sideQuests?.[q.id];
        if (!st || st.status !== 'active') continue;
        const step = q.steps[st.step];
        if (step && step.kind !== 'talk' && (step.target === id || `interact:${step.target}` === id)) {
          return { active: true, text: step.text };
        }
      }
      return { active: false, text: '' };
    }
    if (rt.kind === 'safehouse') {
      return { active: true, text: rt.prompt || `进入安全屋：${rt.label}` };
    }
    if (rt.kind === 'npc') {
      return { active: rt.active, text: rt.prompt || `与${rt.label}交谈` };
    }
    return { active: false, text: '' };
  }

  private updateInteractables(): void {
    const p = this.player;
    let best: { rt: InteractRuntime; text: string; d: number } | null = null;
    for (const rt of this.interactables) {
      const info = this.promptForRuntime(rt);
      if (!info.active || !info.text) continue;
      const d = dist(rt.x, rt.y, p.x, p.y);
      if (d <= (rt.radius || 92) && (!best || d < best.d)) best = { rt, text: info.text, d };
    }
    let bestPickup: { pk: PickupRuntime; d: number } | null = null;
    for (const pk of this.pickups) {
      if (pk.kind !== 'weapon') continue;
      const d = dist(pk.x, pk.y, p.x, p.y);
      if (d <= WEAPON_PICK_RANGE && (!bestPickup || d < bestPickup.d)) bestPickup = { pk, d };
    }
    if (bestPickup && (!best || bestPickup.d <= best.d + 10)) {
      this.promptPickup = bestPickup.pk;
      this.prompt = { text: bestPickup.pk.label, key: 'E', target: null as unknown as InteractRuntime };
    } else if (best) {
      this.promptPickup = null;
      this.prompt = { text: best.text, key: 'E', target: best.rt };
    } else {
      this.promptPickup = null;
      this.prompt = null;
    }
    if (this.input.consumePress('interact')) void this.doInteract();
  }

  private async doInteract(): Promise<void> {
    if (this.modalBusy || this.ended) return;
    if (this.time - this.lastInteractAt < 0.18) return;
    this.lastInteractAt = this.time;
    if (this.promptPickup) {
      const pk = this.promptPickup;
      this.promptPickup = null;
      await this.collectWeaponPickup(pk);
      return;
    }
    const rt = this.prompt?.target;
    if (!rt) return;
    await this.handleInteract(rt);
  }

  private async collectWeaponPickup(pk: PickupRuntime): Promise<void> {
    if (!pk.weapon) return;
    const res = Eco.grantWeapon(this.run, pk.weapon, { fillMag: true });
    if (!res) {
      this.host.ui.toast('无法拾取该武器。', { kind: 'warn', durationMs: 1400 });
      return;
    }
    Eco.switchWeapon(this.run, res.slot);
    this.player.reloading = false;
    this.player.reloadT = 0;
    const name = pk.weapon === 'stun' ? TOOLS.stun.name : WEAPONS[pk.weapon].name;
    this.host.audio.playSfx(sfxName('pickup_weapon'), { volume: 0.65 });
    if (res.replaced && res.replaced !== pk.weapon) {
      const rn = (res.replaced === 'hammer' ? TOOLS.hammer.name : res.replaced === 'stun' ? TOOLS.stun.name : WEAPONS[res.replaced as WeaponId]?.name) ?? res.replaced;
      this.host.ui.toast(`拾取 ${name}（替换 ${rn}）`, { kind: 'pickup', durationMs: 1900 });
    } else {
      this.host.ui.toast(`拾取 ${name}`, { kind: 'pickup', durationMs: 1600 });
    }
    this.pickups = this.pickups.filter((x) => x.id !== pk.id);
    this.persist('safehouse', true);
  }

  private async handleInteract(rt: InteractRuntime): Promise<void> {
    const id = rt.id;
    const content = this.content;
    switch (rt.kind) {
      case 'archive': {
        const aid = id.slice('archive:'.length);
        const a = content.archives.find((x) => x.id === aid);
        if (!a) return;
        if (!this.run.archives.includes(aid)) this.run.archives.push(aid);
        this.host.unlockCodex('archive', aid);
        rt.used = true;
        this.host.audio.playSfx(sfxName('archive'), { volume: 0.6 });
        this.modalBusy = true;
        this.suspendRadio();
        try {
          await this.host.openArchive(aid);
        } finally {
          this.modalBusy = false;
          this.lastTs = 0;
          if (this.host.ui.getModal() === 'none') this.resumeRadio();
        }
        // Keep run.archives and meta.codex consistent across reload/continue even if the
        // player collects an archive between two safehouse checkpoints.
        this.persist('safehouse', true);
        return;
      }
      case 'log': {
        const l = content.logs.find((x) => x.id === id);
        if (!l) return;
        if (!this.run.logs.includes(id)) this.run.logs.push(id);
        this.host.unlockCodex('log', id);
        rt.used = true;
        this.host.audio.playSfx(sfxName('pickup_item'), { volume: 0.55 });
        this.host.ui.toast(`获得日志：${l.title}（可在暂停 → 图鉴中阅读）`, { kind: 'pickup', durationMs: 2600 });
        this.persist('safehouse', true);
        return;
      }
      case 'node': {
        const n = content.nodes.find((x) => x.id === id);
        if (!n) return;
        this.run.nodes.push(n.id);
        rt.used = true;
        this.host.audio.playSfx(sfxName('personal_done'), { volume: 0.7 });
        this.host.ui.toast(`专属节点完成：${n.title}（${this.run.nodes.length}/3）`, { kind: 'success', durationMs: 2600 });
        this.persist('safehouse', true);
        await this.showRawDialogue(
          [{ key: n.voiceKey, speaker: CHARACTERS[this.character].name, text: n.completeText, portraitId: this.character }],
          { variant: 'cutscene', allowSkip: true },
        );
        return;
      }
      case 'main': {
        await this.handleMain(id);
        return;
      }
      case 'quest': {
        this.handleQuestTarget(id);
        return;
      }
      case 'safehouse': {
        const sh = this.map.safehouses.find((s) => `safehouse:${s.id}` === id);
        if (sh) this.openBase(sh.id);
        return;
      }
      case 'npc': {
        const nid = id.slice('npc:'.length) as NpcId;
        await this.talkToNpc(nid);
        return;
      }
      default:
        return;
    }
  }

  /* ------------------------------- main flow ------------------------------ */

  private setPhase(phase: TimePhase): void {
    if (this.phase === phase) return;
    this.phase = phase;
    this.run.phase = phase;
    this.activatePhaseDinos();
    this.syncMusic(true);
    this.syncRain(true);
  }

  private queueRadioSeq(seqId: string, opts: { interrupt?: boolean; source?: RadioEntry['source'] } = {}): void {
    const keys = this.content.radio?.[seqId];
    if (!keys || !keys.length) return;
    const entries: RadioEntry[] = [];
    for (const k of keys) {
      const s = this.content.script[k];
      if (!s) continue;
      entries.push({ key: k, speaker: s.speaker, text: s.text, radio: s.radio !== false, time: 0, source: opts.source ?? 'radio' });
    }
    if (entries.length) this.queueRadioEntries(entries, opts);
  }

  private queueRadioEntries(entries: RadioEntry[], opts: { interrupt?: boolean; source?: RadioEntry['source'] } = {}): void {
    if (opts.interrupt) this.clearRadio();
    for (const e of entries) {
      const clip = e.key ? getVoiceClip(e.key) : undefined;
      const fallback = Math.max(1.8, e.text.length * 0.085 + 0.8);
      e.time = Math.max(fallback, clip ? clip.durationMs / 1000 + 0.45 : 0);
      if (opts.source) e.source = opts.source;
      this.radioQueue.push(e);
    }
    if (!this.radioActive && !this.paused && !this.modalBusy) this.startRadioCurrent();
  }

  private clearRadio(): void {
    this.radioQueue = [];
    this.radioActive = false;
    this.radioTime = 0;
    this.radioStartedAt = 0;
    this.host.audio.stopVoice();
  }

  private suspendRadio(): void {
    if (this.radioActive && this.radioQueue.length) {
      this.radioActive = false;
      this.host.audio.stopVoice();
    }
  }

  private resumeRadio(): void {
    if (!this.radioActive && this.radioQueue.length && !this.paused && !this.modalBusy) {
      const cur = this.radioQueue[0];
      if (cur) {
        this.radioActive = true;
        this.radioStartedAt = this.time;
        const clip = cur.key ? getVoiceClip(cur.key) : undefined;
        cur.time = Math.max(cur.time, clip ? clip.durationMs / 1000 + 0.45 : 1.6);
        if (cur.key) this.host.audio.playVoice(cur.key, { radio: cur.radio });
      }
    }
  }

  private startRadioCurrent(): void {
    const cur = this.radioQueue[0];
    if (!cur) {
      this.radioActive = false;
      return;
    }
    this.radioActive = true;
    this.radioStartedAt = this.time;
    if (cur.key) this.host.audio.playVoice(cur.key, { radio: cur.radio });
  }

  private updateRadio(dt: number): void {
    // A dialogue/archive/base opened earlier in this same update tick must not let the
    // radio (re)start underneath it and steal the voice channel from the dialogue line.
    if (this.modalBusy || this.paused || this.baseOpen) return;
    if (this.host.ui.getModal() !== 'none') return;
    if (!this.radioQueue.length) {
      this.radioActive = false;
      return;
    }
    if (!this.radioActive) this.startRadioCurrent();
    this.radioTime -= dt;
    if (this.radioTime <= 0) {
      this.radioQueue.shift();
      if (this.radioQueue.length) {
        const cur = this.radioQueue[0];
        const clip = cur.key ? getVoiceClip(cur.key) : undefined;
        this.radioTime = Math.max(1.6, clip ? clip.durationMs / 1000 + 0.45 : 0);
        this.startRadioCurrent();
      } else {
        this.radioActive = false;
      }
    }
  }

  private async handleMain(id: string): Promise<void> {
    const chapter = this.run.chapter;
    const steps = MAIN_STEPS[chapter];
    const cur = steps[this.run.mainStep - 1];
    if (!cur || cur.id !== id) return;
    const advance = () => {
      this.run.mainStep = Math.min(steps.length + 1, this.run.mainStep + 1);
    };
    const rt = this.interactables.find((x) => x.id === id);
    if (rt) rt.used = true;
    if (chapter === 1) {
      if (id === 'main:1:ranger-radio') {
        this.flagsSet('rangerContacted', true);
        advance();
        this.queueRadioSeq('ch1_ranger', { interrupt: true });
        this.host.ui.toast('已联系哈蒙德：前往围栏区检查控制箱。', { kind: 'info', durationMs: 2600 });
      } else if (id === 'main:1:paddock') {
        this.flagsSet('storm', true);
        this.flagsSet('powerOn', false);
        advance();
        this.setPhase('night');
        this.ensureBoss();
        this.queueRadioSeq('ch1_storm', { interrupt: true });
        this.queueRadioSeq('ch1_trex');
        this.banner = { title: '风暴登陆 · 围栏断电', detail: '霸王龙已出笼——活下去，前往维护站合上主电闸。', kind: 'danger', until: this.time + 4.5 };
        this.host.ui.toast('电力中断：围栏区陷入黑暗。', { kind: 'danger', durationMs: 3000 });
        this.host.audio.playSfx(sfxName('thunder'), { volume: 0.85 });
        this.host.audio.playSfx(sfxName('alarm'), { volume: 0.55 });
        this.renderer.shake(10, 0.6);
        this.player.noiseT = 3;
      } else if (id === 'main:1:breaker') {
        this.flagsSet('powerOn', true);
        advance();
        this.queueRadioSeq('ch1_breaker', { interrupt: true });
        this.banner = { title: '主电闸已合上', detail: '围栏重新通电——维修通道已解锁。', kind: 'success', until: this.time + 3.2 };
        this.host.ui.toast('供电恢复：电围栏重新带电。', { kind: 'success', durationMs: 2600 });
        this.host.audio.playSfx(sfxName('zap'), { volume: 0.6 });
      } else if (id === 'main:1:exit') {
        advance();
        this.beginChapterEnd(1);
      }
    } else if (chapter === 2) {
      if (id === 'main:2:lobby') {
        this.flagsSet('lobbyReached', true);
        advance();
        this.host.ui.toast('已抵达游客中心：找到林岚，恢复主电源。', { kind: 'info', durationMs: 2600 });
      } else if (id === 'main:2:power') {
        this.flagsSet('powerOn', true);
        advance();
        this.queueRadioSeq('ch2_power', { interrupt: true });
        this.banner = { title: '主电源已恢复', detail: '控制室重新上线——用主控终端打开码头通道。', kind: 'success', until: this.time + 3.4 };
        this.host.ui.toast('主电源恢复：部分照明与电围栏重新上线。', { kind: 'success', durationMs: 2600 });
        this.host.audio.playSfx(sfxName('zap'), { volume: 0.55 });
      } else if (id === 'main:2:terminal') {
        this.flagsSet('terminalUsed', true);
        advance();
        this.queueRadioSeq('ch2_terminal', { interrupt: true });
        this.host.ui.toast('码头通道已解锁：从车库出口离开。', { kind: 'success', durationMs: 2600 });
      } else if (id === 'main:2:exit') {
        advance();
        this.beginChapterEnd(2);
      }
    } else {
      if (id === 'main:3:lure') {
        this.flagsSet('lureReached', true);
        advance();
        this.host.ui.toast('已与阿海会合：合上围栏电闸，再启动诱饵广播。', { kind: 'info', durationMs: 2600 });
      } else if (id === 'main:3:breaker') {
        this.flagsSet('powerOn', true);
        advance();
        this.host.ui.toast('诱饵区围栏已通电——靠近的恐龙会触电。', { kind: 'success', durationMs: 2400 });
        this.host.audio.playSfx(sfxName('zap'), { volume: 0.62 });
      } else if (id === 'main:3:console') {
        this.flagsSet('lureOn', true);
        advance();
        this.setPhase('dawn');
        // additional brawl actors if the map lacks enough
        const activeHostiles = this.dinos.filter((d) => d.active && !d.dead && (d.species === 'raptor' || d.species === 'dilophosaurus')).length;
        const arena = this.map.anchors?.['arena'] ?? this.map.anchors?.['brawl'] ?? { x: this.map.width * 0.55, y: this.map.height * 0.5 };
        if (activeHostiles < 2) {
          for (let i = 0; i < 2; i += 1) {
            const ang = (i / 2) * Math.PI * 2 + 0.4;
            const d = this.addDino('raptor', clamp(arena.x + Math.cos(ang) * 170, 80, this.map.width - 80), clamp(arena.y + Math.sin(ang) * 170, 80, this.map.height - 80), {
              behavior: 'hunt', group: 'brawl', transient: true, eventId: 'brawl',
            });
            d.active = true;
          }
        }
        const trex = this.dinos.find((d) => d.species === 'trex' && !d.dead);
        if (trex) {
          trex.active = true;
          trex.aggroT = Math.max(trex.aggroT, 8);
          trex.lastSeenX = arena.x;
          trex.lastSeenY = arena.y;
          trex.lastSeenT = this.time;
        } else {
          this.ensureBoss();
        }
        this.updateNPCPlacement();
        this.queueRadioSeq('ch3_lure', { interrupt: true });
        this.queueRadioSeq('ch3_brawl');
        this.banner = { title: '诱饵广播启动 · 破晓', detail: '乱斗开始了——穿过乱斗场，打开码头闸门。', kind: 'danger', until: this.time + 5 };
        this.host.audio.playSfx(sfxName('alarm'), { volume: 0.7 });
        this.host.audio.playSfx(sfxName('roar_trex'), { volume: 0.85 });
        this.renderer.shake(12, 0.7);
      } else if (id === 'main:3:gate') {
        this.flagsSet('gateOpen', true);
        advance();
        this.queueRadioSeq('ch3_gate', { interrupt: true });
        this.host.ui.toast('码头闸门已打开：登船撤离。', { kind: 'success', durationMs: 2400 });
      } else if (id === 'main:3:boat') {
        advance();
        this.beginChapterEnd(3);
      }
    }
    this.persist('safehouse', true);
    this.pushHud();
  }

  private beginChapterEnd(chapter: ChapterId): void {
    if (this.pendingChapterEnd) return;
    this.resolveChapterForEnd();
    this.queueRadioSeq(CHAPTER_OUTRO_RADIO[chapter], { interrupt: true });
    this.pendingChapterEnd = chapter;
    this.pendingEndAt = this.time + 1.2;
    this.persist('end');
    this.banner = { title: chapter === 3 ? '登船撤离' : '章节完成', detail: chapter === 3 ? '船离开码头，天亮了。' : '正在前往下一区域…', kind: 'success', until: this.time + 3.5 };
  }

  private resolveChapterForEnd(): void {
    const res = Prog.resolveChapterEnd(this.run, this.content.sideQuests, this.content.npcs, this.run.chapter, this.time);
    for (const npc of res.npcs ?? []) {
      if (npc.rescued) this.host.unlockCodex('npc', npc.id);
    }
    this.run.stats.sideQuestsDone = res.sideQuestsDone ?? this.run.stats.sideQuestsDone;
    this.run.stats.npcsRescued = res.npcsRescued ?? this.run.stats.npcsRescued;
    this.persist('end');
  }

  private updatePendingEnd(dt: number): void {
    void dt;
    if (!this.pendingChapterEnd || this.ended) return;
    if (this.time >= this.pendingEndAt && !this.radioActive && this.radioQueue.length === 0) {
      const ch = this.pendingChapterEnd;
      this.ended = true;
      this.running = false;
      if (this.rafId) cancelAnimationFrame(this.rafId);
      this.input.setEnabled(false);
      this.input.reset();
      this.host.audio.stopVoice();
      this.persist('end');
      this.host.saveRun(this.run, 'end');
      if (ch === 3) this.host.onEnding(this.run);
      else this.host.onChapterComplete(this.run, ch);
    }
  }

  /* ------------------------------ quests / NPC ---------------------------- */

  private questState(id: string): SideQuestState | undefined {
    return this.run.sideQuests?.[id];
  }

  private triggerQuestEvent(evt: { type: 'interact' | 'talk' | 'collect' | 'kill'; target: string }): { advanced: number; completed: string[] } {
    let res: ReturnType<typeof Prog.recordEvent>;
    try {
      const mapped: { type: 'interact' | 'talk' | 'kill'; target?: string; npc?: string; species?: string } =
        evt.type === 'talk' ? { type: 'talk', npc: evt.target.replace(/^talk:/, '') }
          : evt.type === 'kill' ? { type: 'kill', species: evt.target.replace(/^kill:/, '') }
            : { type: 'interact', target: evt.target };
      res = Prog.recordEvent(this.run, this.content.sideQuests, mapped as never, this.time);
    } catch {
      return { advanced: 0, completed: [] };
    }
    let advanced = 0;
    const completed: string[] = [];
    for (const a of res.advanced ?? []) {
      advanced += 1;
      if (a.completed) {
        completed.push(a.questId);
        const q = this.content.sideQuests.find((x) => x.id === a.questId);
        if (q) {
          this.host.ui.toast(`支线完成：${q.title}`, { kind: 'success', durationMs: 3000 });
          this.host.audio.playSfx(sfxName('quest'), { volume: 0.7 });
          this.host.audio.playSfx(sfxName('personal_done'), { volume: 0.55 });
          if (q.radioDone && q.radioDone.length) this.queueRadioSeqKeys(q.radioDone);
          if (q.rescueNpc) this.host.unlockCodex('npc', q.rescueNpc);
          for (const logId of q.rewards.logs ?? []) this.host.unlockCodex('log', logId);
        }
      } else {
        const q = this.content.sideQuests.find((x) => x.id === a.questId);
        if (q) {
          const step = q.steps[a.step];
          this.host.ui.toast(`委托更新：${q.title}${step ? ` — ${step.text}` : ''}`, { kind: 'info', durationMs: 2400 });
          this.host.audio.playSfx(sfxName('pickup_item'), { volume: 0.4 });
        }
      }
    }
    if (advanced) {
      this.run.stats.sideQuestsDone = Object.values(this.run.sideQuests).filter((s) => s.status === 'done').length;
      this.persist('safehouse', true);
    }
    return { advanced, completed };
  }

  private queueRadioSeqKeys(keys: string[], opts: { interrupt?: boolean } = {}): void {
    const entries: RadioEntry[] = [];
    for (const k of keys) {
      const s = this.content.script[k];
      if (s) entries.push({ key: k, speaker: s.speaker, text: s.text, radio: s.radio !== false, time: 0, source: 'radio' });
    }
    if (entries.length) this.queueRadioEntries(entries, { interrupt: !!opts.interrupt });
  }

  private handleQuestTarget(id: string): void {
    const before = this.run.sideQuests;
    const res = this.triggerQuestEvent({ type: 'interact', target: id });
    if (res.advanced < 1) {
      void before;
      const q = this.content.sideQuests.find((item) => item.steps.some((st) => st.target === id));
      if (q) this.host.ui.toast('这不是当前委托目标。', { kind: 'info', durationMs: 1500 });
    }
    void this.run.sideQuests;
  }

  private startRadioAutoQuest(qid: string): void {
    const q = this.content.sideQuests.find((x) => x.id === qid);
    if (!q) return;
    try {
      const r = Prog.offerQuest(this.run, q, this.time);
      if (r.ok) {
        this.host.ui.toast(`新的无线电委托：${q.title}`, { kind: 'quest', durationMs: 3000 });
        if (q.radioOffer && q.radioOffer.length) {
          window.setTimeout(() => {
            if (this.running) this.queueRadioSeqKeys(q.radioOffer!);
          }, 600);
        }
        this.persist('safehouse', true);
      }
    } catch {
      /* ignore */
    }
  }

  private portraitIdForSpeaker(speaker: string): string | undefined {
    const map: Record<string, string> = {
      格兰特: 'grant', 萨特勒: 'sattler', 马尔科姆: 'malcolm', 穆尔多: 'muldoon',
      老周: 'zhou', 小满: 'xiaoman', 林岚: 'linlan', 阿海: 'ahai',
      艾伦·格兰特: 'grant', 艾莉·萨特勒: 'sattler', 伊恩·马尔科姆: 'malcolm', 罗伯特·穆尔多: 'muldoon',
    };
    return map[speaker];
  }

  private rawLineForScript(key: string): RawLine | null {
    const s = this.content.script[key];
    if (!s) return null;
    return {
      key, speaker: s.speaker, text: s.text, radio: !!s.radio,
      portraitId: s.radio ? undefined : this.portraitIdForSpeaker(s.speaker),
    };
  }

  private autoMsFor(key: string | undefined, text: string): number {
    if (!key) return 0;
    const clip = getVoiceClip(key);
    if (clip) return Math.max(1600, clip.durationMs + 620);
    return Math.max(2400, 1300 + text.length * 72);
  }

  private async showRawDialogue(
    lines: RawLine[],
    opts: { variant: 'cutscene' | 'npc'; allowSkip?: boolean; choices?: DialogueChoice },
  ): Promise<DialogueResult> {
    if (!lines.length) return { skipped: true, choiceId: null };
    this.modalBusy = true;
    this.input.setEnabled(false);
    this.suspendRadio();
    this.host.audio.stopVoice();
    const data: DialogueData = {
      variant: opts.variant,
      lines: lines.map((l) => ({
        speaker: l.speaker, text: l.text, radio: !!l.radio,
        portraitUrl: l.portraitId ? this.host.portraitUrl(l.portraitId) : undefined,
      })),
      autoAdvanceAtMs: lines.map((l) => this.autoMsFor(l.key, l.text)),
      allowSkip: opts.choices ? false : (opts.allowSkip ?? opts.variant === 'cutscene'),
      choices: opts.choices,
      onLineShow: (i) => {
        const l = lines[i];
        if (l?.key) this.host.audio.playVoice(l.key, { radio: !!l.radio });
      },
    };
    let result: DialogueResult = { skipped: true, choiceId: null };
    try {
      result = await this.host.ui.showDialogue(data);
    } catch {
      /* ignore */
    }
    this.host.audio.stopVoice();
    this.modalBusy = false;
    this.lastTs = 0;
    this.input.setEnabled(this.host.ui.getModal() === 'none');
    this.resumeRadio();
    return result;
  }

  private async showScriptDialogue(keys: string[], opts: { variant?: 'cutscene' | 'npc'; allowSkip?: boolean } = {}): Promise<DialogueResult> {
    const lines = keys.map((k) => this.rawLineForScript(k)).filter((x): x is RawLine => !!x);
    return this.showRawDialogue(lines, { variant: opts.variant ?? 'npc', allowSkip: opts.allowSkip ?? false });
  }

  private async talkToNpc(npcId: NpcId): Promise<void> {
    const npc = this.content.npcs[npcId];
    if (!npc) return;
    const st = this.run.npcs[npcId] ?? { status: 'unknown' as NpcStatus, met: false };
    st.met = true;
    if (st.status === 'unknown') st.status = 'met';
    this.run.npcs[npcId] = st;
    this.host.unlockCodex('npc', npcId);
    this.host.audio.playSfx(sfxName('ui_click'), { volume: 0.4 });
    const state = this.questState.bind(this);
    const activeFromNpc = this.content.sideQuests.filter((q) => q.chapter === this.run.chapter && q.giver === npcId && state(q.id)?.status === 'active');
    // 1) talk-to-complete step
    const talkCompleter = activeFromNpc.find((q) => {
      const s = state(q.id);
      const step = s ? q.steps[s.step] : undefined;
      return !!step && step.kind === 'talk' && (step.target === npcId || step.target === `talk:${npcId}`);
    });
    if (talkCompleter) {
      this.triggerQuestEvent({ type: 'talk', target: npcId });
      const keys = npc.questDone?.[talkCompleter.id] ?? npc.greeting;
      await this.showScriptDialogue(keys, { variant: 'npc' });
      return;
    }
    // 2) active quest hint
    if (activeFromNpc.length) {
      const q = activeFromNpc[0];
      const keys = npc.questActive?.[q.id] ?? npc.greeting;
      await this.showScriptDialogue(keys, { variant: 'npc' });
      return;
    }
    // 3) offerable quest
    const offer = (npc.questOffers ?? []).find((o) => {
      const s = state(o.questId);
      return !s || s.status === 'offered';
    });
    if (offer) {
      const q = this.content.sideQuests.find((x) => x.id === offer.questId);
      if (q) {
        try {
          Prog.offerQuest(this.run, q, this.time);
        } catch {
          /* ignore */
        }
        const base = offer.lines.map((k) => this.rawLineForScript(k)).filter((x): x is RawLine => !!x);
        const lines = base.length ? base : (npc.greeting.map((k) => this.rawLineForScript(k)).filter((x): x is RawLine => !!x));
        const choice: DialogueChoice = {
          prompt: `是否接受委托「${q.title}」？`,
          options: [
            { id: 'accept', label: offer.acceptLabel ?? '接受委托' },
            { id: 'decline', label: offer.declineLabel ?? '先不接' },
          ],
        };
        const res = await this.showRawDialogue(lines, { variant: 'npc', choices: choice });
        if (res.choiceId === 'accept') {
          const r = Prog.acceptQuest(this.run, q, this.time);
          if (r.ok) {
            this.host.ui.toast(`已接受委托：${q.title}`, { kind: 'quest', durationMs: 2600 });
            this.host.audio.playSfx(sfxName('quest'), { volume: 0.6 });
            this.host.audio.playSfx(sfxName('ui_confirm'), { volume: 0.5 });
            this.persist('safehouse', true);
          }
        } else if (res.choiceId === 'decline') {
          Prog.declineQuest(this.run, q, this.time);
          this.host.ui.toast(`已婉拒委托：${q.title}`, { kind: 'info', durationMs: 2200 });
          this.persist('safehouse', true);
        }
        return;
      }
    }
    // 4) greeting / idle
    const doneShown = this.npcDoneShown.has(npcId);
    const keys = st.met && doneShown ? npc.idle : npc.greeting;
    this.npcDoneShown.add(npcId);
    const lines = (keys.length ? keys : npc.greeting).map((k) => this.rawLineForScript(k)).filter((x): x is RawLine => !!x);
    if (lines.length) await this.showRawDialogue(lines, { variant: 'npc' });
    this.persist('safehouse', true);
  }

  private updateNPCPlacement(): void {
    if (this.run.chapter !== 3 || !this.flagsGet('lureOn')) return;
    const a = this.map.anchors?.['ahai-dock'];
    if (!a) return;
    const it = this.interactables.find((x) => x.id === 'npc:ahai');
    if (it) {
      it.x = a.x;
      it.y = a.y;
    }
  }

  /* ------------------------------- events --------------------------------- */

  private stormBoostT = 0;
  private powerOutT = 0;
  private campAttackSafehouse: string | null = null;
  private lightningT2 = 7;
  private eventCheckT = 0;

  private eventById(id: string): DynamicEventDef | null {
    return this.content.events.find((e) => e.id === id) ?? null;
  }

  private updateEvents(dt: number): void {
    this.stormBoostT = Math.max(0, this.stormBoostT - dt);
    this.powerOutT = Math.max(0, this.powerOutT - dt);
    this.stormNow = Math.max(0, Math.min(1, this.stormNow));
    // expiry of active event
    if (this.run.events.active && this.run.events.activeUntil !== undefined && this.time >= this.run.events.activeUntil) {
      this.finishCurrentEvent('expired');
    }
    if (this.pendingChapterEnd || this.ended) return;
    this.eventCheckT -= dt;
    if (this.eventCheckT > 0) return;
    this.eventCheckT = 0.5;
    if (this.run.events.active) return;
    const ev = Prog.pickEvent(this.run, this.run.chapter, this.content.events, this.time, this.rng, this.phase);
    if (!ev) return;
    const res = Prog.startEvent(this.run, ev, this.time);
    if (res.ok) this.applyEventStart(ev);
  }

  private applyEventStart(ev: DynamicEventDef): void {
    this.host.audio.playSfx(sfxName('event_alert'), { volume: 0.62 });
    this.banner = { title: ev.title, detail: '动态事件', kind: ev.type === 'pack_hunt' || ev.type === 'camp_attack' ? 'danger' : 'info', until: this.time + 4.2 };
    this.host.ui.toast(`事件：${ev.title}`, { kind: ev.type === 'pack_hunt' || ev.type === 'camp_attack' ? 'danger' : 'info', durationMs: 3000 });
    // Event alerts may preempt the ambient chapter/character intro, but must never cut
    // main-story radio (ranger/storm/outro); in that case they queue behind it.
    const ambientOnly = this.radioQueue.length > 0 && this.radioQueue.every((r) => /^ch[123]_(intro|char_)/.test(r.key ?? '') || r.key === 'ch2_kids_other');
    this.queueRadioSeqKeys([ev.textKey], { interrupt: ambientOnly });
    const anchor = Prog.getEventAnchor(ev, this.run, this.map, this.map.safehouses);
    const offset = (min: number, max: number) => {
      const a = this.rng() * Math.PI * 2;
      const r = min + this.rng() * (max - min);
      return { x: clamp(anchor.x + Math.cos(a) * r, 70, this.map.width - 70), y: clamp(anchor.y + Math.sin(a) * r, 70, this.map.height - 70) };
    };
    if (ev.type === 'storm_front') {
      this.stormBoostT = Math.max(this.stormBoostT, ev.durationSec);
      this.lightningFlashT = 0.24;
      this.host.audio.playSfx(sfxName('thunder'), { volume: 0.8 });
      this.renderer.shake(4, 0.4);
    } else if (ev.type === 'power_out') {
      this.powerOutT = Math.max(this.powerOutT, ev.durationSec);
      this.host.audio.playSfx(sfxName('alarm'), { volume: 0.55 });
      this.host.ui.toast('电力中断：灯光熄灭，黑暗里什么都有可能靠近。', { kind: 'warn', durationMs: 2600 });
    } else if (ev.type === 'fence_fault') {
      const p = offset(120, 260);
      this.addEffect('shock', p.x, p.y, { radius: 90, color: '#c9f4ff', ttl: 0.5 });
      this.addEffect('spark', p.x, p.y, { radius: 34, color: '#c9f4ff', ttl: 0.35 });
      this.host.audio.playSfx(sfxName('zap'), { volume: 0.62 });
    } else if (ev.type === 'migration') {
      const group = `evt:${ev.id}`;
      for (let i = 0; i < 3; i += 1) {
        const p = offset(160, 320);
        const d = this.addDino('gallimimus', p.x, p.y, { behavior: 'ambient', group, transient: true, eventId: ev.id });
        d.active = true;
        d.fleeT = 2;
        this.eventDinoIds.add(d.id);
      }
      if (this.run.chapter !== 2) {
        const p = offset(260, 380);
        const b = this.addDino('brachiosaurus', p.x, p.y, { behavior: 'ambient', transient: true, eventId: ev.id });
        b.active = true;
        this.eventDinoIds.add(b.id);
      }
    } else if (ev.type === 'pack_hunt') {
      const count = this.run.chapter === 3 ? 3 : 2;
      const group = `evt:${ev.id}`;
      for (let i = 0; i < count; i += 1) {
        const p = offset(480, 680);
        const d = this.addDino(i === 0 && this.run.chapter === 2 ? 'dilophosaurus' : 'raptor', p.x, p.y, { behavior: 'hunt', group, transient: true, eventId: ev.id });
        d.active = true;
        d.aggroT = 7;
        d.lastSeenT = this.time;
        d.lastSeenX = this.player.x;
        d.lastSeenY = this.player.y;
        d.state = 'alert';
        d.stateT = 0.3;
        this.eventDinoIds.add(d.id);
      }
    } else if (ev.type === 'camp_attack') {
      const shId = anchor.id && this.map.safehouses.some((s) => s.id === anchor.id) ? anchor.id : (this.nearestSafehouse(this.player.x, this.player.y)?.id ?? this.map.safehouses[0]?.id ?? '');
      this.campAttackSafehouse = shId || null;
      const sh = this.map.safehouses.find((s) => s.id === shId);
      const baseX = sh ? (sh.doorX ?? sh.x) : anchor.x;
      const baseY = sh ? (sh.doorY ?? sh.y) : anchor.y;
      const group = `evt:${ev.id}`;
      for (let i = 0; i < 2; i += 1) {
        const a = this.rng() * Math.PI * 2;
        const x = clamp(baseX + Math.cos(a) * 250, 70, this.map.width - 70);
        const y = clamp(baseY + Math.sin(a) * 250, 70, this.map.height - 70);
        const d = this.addDino('raptor', x, y, { behavior: 'hunt', group, transient: true, eventId: ev.id });
        d.active = true;
        d.aggroT = 7;
        d.lastSeenT = this.time;
        d.lastSeenX = baseX;
        d.lastSeenY = baseY;
        d.state = 'alert';
        d.stateT = 0.3;
        d.homeX = baseX;
        d.homeY = baseY;
        this.eventDinoIds.add(d.id);
      }
      this.host.ui.toast('营地遇袭：回防安全屋，或依靠路障撑过去。', { kind: 'danger', durationMs: 2800 });
    } else if (ev.type === 'supply_drop' || ev.type === 'distress_call') {
      const p = offset(240, 360);
      const qid = `evt-${++this.eventSeq}`;
      if (ev.type === 'supply_drop') {
        this.pickups.push({
          id: `drop:${qid}`, x: p.x, y: p.y, kind: 'supplies', label: '空投补给', icon: 'item:medkit',
          radius: AUTO_PICK_RANGE, items: { medkit: 1, battery: 1, decoy: 1, trap: 1 }, expireAt: this.time + 120,
        });
        this.pickups.push({
          id: `dropammo:${qid}`, x: p.x + 34, y: p.y + 22, kind: 'ammo', label: '空投弹药', icon: 'ammo:pistol',
          radius: AUTO_PICK_RANGE, ammo: 'ammo_pistol', ammoAmount: 12, expireAt: this.time + 120,
        });
        this.pickups.push({
          id: `dropammo2:${qid}`, x: p.x - 30, y: p.y + 28, kind: 'ammo', label: '空投弹药', icon: 'ammo:rifle',
          radius: AUTO_PICK_RANGE, ammo: 'ammo_rifle', ammoAmount: 6, expireAt: this.time + 120,
        });
      } else {
        this.pickups.push({
          id: `rescue:${qid}`, x: p.x, y: p.y, kind: 'supplies', label: '求救信号标记的补给', icon: 'item:medkit',
          radius: AUTO_PICK_RANGE, items: { medkit: 1, battery: 1 }, expireAt: this.time + 100,
        });
      }
      this.host.ui.toast(ev.type === 'supply_drop' ? '空投补给已落地：地图上出现临时标记。' : '收到求救信号：附近有遗留物资。', { kind: 'success', durationMs: 2600 });
      this.addEffect('ring', p.x, p.y, { radius: 80, color: '#ffd27a', ttl: 0.6 });
      this.addEffect('smoke', p.x, p.y, { radius: 70, color: '#a8aaa0', ttl: 1.4 });
    } else if (ev.type === 'radio_signal') {
      const radioLvl = Prog.radioIntelLevel(this.run);
      let revealed = 0;
      for (const c of this.map.caches) {
        if (!this.run.discovered.includes(`cache:${c.id}`) && dist(c.x, c.y, this.player.x, this.player.y) < 1500) {
          this.run.discovered.push(`cache:${c.id}`);
          revealed += 1;
        }
      }
      for (const n of this.map.nests) {
        if (!this.run.discovered.includes(`nest:${n.id}`)) {
          this.run.discovered.push(`nest:${n.id}`);
          revealed += 1;
        }
      }
      void radioLvl;
      this.host.ui.toast(revealed ? `无线电信号：标记了 ${revealed} 处补给/巢穴。` : '无线电信号：频道里只有风暴杂音。', { kind: 'info', durationMs: 2600 });
    }
  }

  private finishCurrentEvent(outcome: 'resolved' | 'done' | 'expired'): void {
    const id = this.run.events.active;
    if (!id) return;
    const def = this.eventById(id);
    try {
      Prog.finishEvent(this.run, id, outcome, { nowSec: this.time, event: def ?? undefined, events: this.content.events });
    } catch {
      /* ignore */
    }
    if (def?.type === 'camp_attack' && this.campAttackSafehouse) {
      try {
        const res = Prog.applyCampAttackPenalty(this.run, this.campAttackSafehouse, { nowSec: this.time });
        if (res.changed) this.host.ui.toast('营地遇袭：本阶段补给被破坏。加固路障可以避免损失。', { kind: 'warn', durationMs: 3200 });
        else if (res.impact.resupplyProtected) this.host.ui.toast('路障挡住了袭击：补给完好。', { kind: 'success', durationMs: 2600 });
      } catch {
        /* ignore */
      }
      this.campAttackSafehouse = null;
    }
    // remove dormant event dinos; leave active hunters until killed
    this.dinos = this.dinos.filter((d) => {
      if (d.eventId !== id || d.dead) return true;
      if (def?.type === 'migration' || def?.type === 'supply_drop' || def?.type === 'distress_call') return false;
      return true;
    });
    this.persist('safehouse', true);
  }

  private triggerEventById(id: string): boolean {
    const ev = this.eventById(id);
    if (!ev) return false;
    if (this.run.events.active && this.run.events.active !== id) this.finishCurrentEvent('expired');
    const res = Prog.startEvent(this.run, ev, this.time);
    if (!res.ok) return false;
    this.applyEventStart(ev);
    return true;
  }

  /* --------------------------- environment / audio ------------------------ */

  private updateEnvironment(dt: number): void {
    const info = PHASE_INFO[this.phase] ?? PHASE_INFO.day;
    const ch = this.run.chapter;
    let rain = this.phase === 'day' ? 0.26 : this.phase === 'dusk' ? 0.72 : this.phase === 'night' ? 0.95 : this.phase === 'predawn' ? 0.62 : 0.3;
    if (ch === 2) rain = this.phase === 'night' ? 0.52 : rain * 0.75;
    if (this.stormBoostT > 0) rain = Math.min(1, rain + 0.16);
    if (this.map.atmosphere?.baseRain !== undefined) rain = Math.min(1, (rain + this.map.atmosphere.baseRain) / 2 + (this.stormBoostT > 0 ? 0.12 : 0));
    this.rainNow += (rain - this.rainNow) * Math.min(1, dt * 1.6);
    let storm = this.phase === 'day' ? 0.12 : this.phase === 'dusk' ? 0.68 : this.phase === 'night' ? 0.86 : this.phase === 'predawn' ? 0.45 : 0.15;
    if (ch === 2) storm *= 0.72;
    if (this.stormBoostT > 0) storm = Math.min(1, storm + 0.25);
    this.stormNow += (storm - this.stormNow) * Math.min(1, dt * 1.5);
    let dark = info.darkness;
    if (ch === 2 && this.phase === 'night') dark = Math.min(dark, 0.8);
    if (this.map.atmosphere?.interior) dark = Math.max(0, dark - 0.08);
    if (this.powerOutT > 0) dark = Math.min(0.94, dark + 0.07);
    if (this.stormBoostT > 0) dark = Math.min(0.94, dark + 0.03);
    this.darkness += (dark - this.darkness) * Math.min(1, dt * 2.2);
    // lightning
    const canLightning = !this.map.atmosphere?.interior && (this.phase === 'night' || this.phase === 'dusk' || this.phase === 'predawn');
    if (canLightning) {
      this.lightningT2 -= dt;
      if (this.lightningT2 <= 0 && this.rainNow > 0.45) {
        this.lightningT2 = 6.5 + this.rng() * 8;
        this.lightningFlashT = 0.2;
        this.host.audio.playSfx(sfxName('thunder'), { volume: 0.34 + this.rainNow * 0.38, rate: 0.9 + this.rng() * 0.15 });
        this.renderer.shake(2.4, 0.32);
      }
    }
  }

  private syncMusic(force = false): void {
    let mood: MusicMood = 'day';
    const chasing = this.dinos.filter((d) => d.active && !d.dead && d.aggroT > 0 && dist(d.x, d.y, this.player.x, this.player.y) < 780);
    const trexChasing = chasing.some((d) => d.species === 'trex');
    const nearSafe = this.nearestSafehouseDist(this.player.x, this.player.y);
    if (trexChasing) mood = 'boss';
    else if (chasing.length) mood = 'chase';
    else if (nearSafe && nearSafe.d < 300) mood = 'safehouse';
    else if (this.run.chapter === 2) mood = 'interior';
    else if (this.run.chapter === 3) mood = this.phase === 'dawn' ? 'dawn' : 'night';
    else mood = this.phase === 'day' ? 'day' : 'night';
    if (force || mood !== this.lastMusic) {
      this.lastMusic = mood;
      try {
        this.host.audio.setMusic(mood);
      } catch {
        /* ignore */
      }
    }
  }

  private syncRain(force = false): void {
    if (force || Math.abs(this.rainNow - this.lastRain) > 0.05) {
      this.lastRain = this.rainNow;
      try {
        this.host.audio.setRain(this.rainNow);
      } catch {
        /* ignore */
      }
    }
  }

  private updateAudioState(dt: number): void {
    const chasing = this.dinos.filter((d) => d.active && !d.dead && d.aggroT > 0 && dist(d.x, d.y, this.player.x, this.player.y) < 780);
    let danger = 0;
    let trexAgro: DinoRuntime | null = null;
    for (const d of chasing) {
      const dd = dist(d.x, d.y, this.player.x, this.player.y);
      const lvl = clamp01(1 - dd / 780) * (d.species === 'trex' ? 1.2 : 0.7);
      danger = Math.max(danger, lvl);
      if (d.species === 'trex') trexAgro = d;
    }
    if (danger > 0) this.dangerValue = Math.max(this.dangerValue, danger);
    this.dangerValue = Math.max(0, Math.min(1, this.dangerValue));
    this.syncMusic();
    this.syncRain();
    if (this.dangerValue > 0.3 || trexAgro) {
      this.heartbeatT -= dt;
      if (this.heartbeatT <= 0) {
        this.heartbeatT = 0.58 + (1 - this.dangerValue) * 0.28;
        this.host.audio.playSfx(sfxName('heartbeat'), { volume: 0.3 + this.dangerValue * 0.34 });
      }
    } else {
      this.heartbeatT = 0.2;
    }
  }

  private isTouchDevice(): boolean {
    return typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }

  /* ------------------------- safehouse / base / craft --------------------- */

  private npcForSafehouse(id: string): NpcId | null {
    if (id === 'ch1-ranger' || id === 'ch1-shed') return 'zhou';
    if (id === 'ch2-lobby' || id === 'ch2-security') return 'linlan';
    if (id === 'ch3-lure' || id === 'ch3-dock') return 'ahai';
    return null;
  }

  private openBase(safehouseId: string): void {
    const sh = this.map.safehouses.find((s) => s.id === safehouseId);
    if (!sh) return;
    if (this.modalBusy || this.baseOpen) return;
    this.currentSafehouseId = safehouseId;
    this.baseOpen = true;
    this.input.setEnabled(false);
    this.input.reset();
    this.suspendRadio();
    const base = Eco.ensureBase(this.run, safehouseId);
    base.visited = true;
    this.host.audio.playSfx(sfxName('checkpoint'), { volume: 0.55 });
    this.persist('safehouse');
    this.host.ui.showBase(this.buildBaseModel());
  }

  private closeBase(): void {
    if (!this.baseOpen) return;
    this.baseOpen = false;
    this.host.ui.hideBase();
    this.host.audio.playSfx(sfxName('ui_back'), { volume: 0.42 });
    this.persist('safehouse');
    this.lastTs = 0;
    this.input.setEnabled(this.host.ui.getModal() === 'none');
    this.resumeRadio();
    this.pushHud();
  }

  private baseCostModel(cost: { materials?: Partial<Record<MaterialId, number>>; parts?: Partial<Record<'part_barricade' | 'part_light', number>> }): CostModel {
    return { materials: cost.materials ?? {}, parts: cost.parts };
  }

  private buildBaseModel(): BaseModel {
    const shId = this.currentSafehouseId ?? this.map.safehouses[0]?.id ?? '';
    const sh = this.map.safehouses.find((s) => s.id === shId);
    const npcId = this.npcForSafehouse(shId);
    const npcState = npcId ? this.run.npcs?.[npcId] : undefined;
    const npcDef = npcId ? this.content.npcs[npcId] : undefined;
    const showNpc = !!(npcId && npcDef && (npcState?.met || npcState?.status === 'rescued'));
    const upgrades: BaseUpgradeRow[] = [];
    for (const id of Object.keys(UPGRADES) as UpgradeId[]) {
      const def = UPGRADES[id];
      const level = Eco.baseUpgradeLevel(this.run, shId, id);
      const maxLevel = UPGRADE_MAX_LEVEL[id];
      const row: BaseUpgradeRow = {
        id, name: def.name, icon: def.icon, desc: def.desc, level, maxLevel,
        currentEffect: level > 0 ? def.levels[level - 1]?.effect : undefined,
      };
      if (level < maxLevel) {
        const cost = Eco.upgradeCost(this.run, shId, id);
        const chk = Eco.canUpgrade(this.run, shId, id);
        row.next = {
          cost: this.baseCostModel(cost),
          effect: def.levels[level]?.effect ?? '',
          canAfford: chk.ok,
          reason: chk.ok ? undefined : chk.reason,
        };
      }
      upgrades.push(row);
    }
    const recipes: BaseRecipeRow[] = [];
    for (const r of RECIPES) {
      const chk = EconSafe(() => Eco.canCraft(this.run, r.id, shId));
      const cost = EconSafe(() => Eco.craftCost(this.run, r.id, shId)) ?? r.cost;
      const outputLabel = r.output.item === 'syringe' ? `应急针 ×${r.output.count}` : `${(CONSUMABLES as Record<string, { name: string }>)[r.output.item]?.name ?? r.output.item} ×${r.output.count}`;
      recipes.push({
        id: r.id, name: r.name, desc: r.desc, icon: r.icon, cost: cost ?? r.cost, outputLabel,
        canCraft: !!chk?.ok, reason: chk?.ok ? undefined : chk?.reason,
      });
    }
    const bedLvl = Eco.baseUpgradeLevel(this.run, shId, 'bed');
    const rest = Eco.restEffect(this.run, shId);
    const resupplied = Eco.isResupplied(this.run, shId);
    const waitOptions: BaseWaitOption[] = Prog.waitOptionsFor(this.run.chapter, this.phase, { bedLevel: bedLvl });
    return {
      safehouse: {
        id: shId, name: sh?.name ?? '安全屋', chapter: this.run.chapter,
        regionTitle: this.map.title,
        npc: showNpc && npcDef ? { name: npcDef.name, role: npcDef.role, bonus: npcDef.bonus } : null,
      },
      materials: { ...this.run.materials },
      counts: {
        medkits: this.run.inventory.medkit ?? 0, batteries: this.run.inventory.battery ?? 0,
        decoys: this.run.inventory.decoy ?? 0, traps: this.run.inventory.trap ?? 0,
        part_barricade: this.run.inventory.part_barricade ?? 0, part_light: this.run.inventory.part_light ?? 0,
      },
      syringes: { current: this.run.syringes, cap: this.run.syringeCap },
      upgrades,
      recipes,
      actions: {
        canRest: rest.canRest,
        restEffect: rest.canRest ? `恢复 ${rest.hpGain} 生命并回满体力（自动存档）` : (rest.reason ?? '需要床铺 L1'),
        canSave: true,
        canResupply: !resupplied,
        resupplyLabel: resupplied ? '本阶段已补给' : '领取安全屋补给（弹药/电池/医疗/材料/应急针补满）',
        resupplyReason: resupplied ? '推进章节或等待天色变化后可再次补给' : undefined,
        waitOptions,
        workbenchLevel: Eco.workbenchLevel(this.run, shId),
      },
      note: showNpc && npcDef ? `驻留：${npcDef.name} — ${npcDef.bonus}` : '救下更多幸存者，他们会成为你的后援。',
    };
  }

  private handleBaseAction(action: BaseAction): void {
    if (!this.baseOpen) return;
    const shId = this.currentSafehouseId ?? this.map.safehouses[0]?.id ?? '';
    const refresh = () => {
      this.persist('safehouse');
      this.host.ui.updateBase(this.buildBaseModel());
      this.pushHud();
    };
    try {
      if (action.type === 'close') {
        this.closeBase();
        return;
      }
      if (action.type === 'save') {
        this.persist('safehouse');
        this.host.audio.playSfx(sfxName('save'), { volume: 0.6 });
        this.host.ui.toast('进度已保存。', { kind: 'success', durationMs: 1800 });
        refresh();
        return;
      }
      if (action.type === 'rest') {
        const res = Eco.applyRest(this.run, shId);
        if (!res.ok) {
          this.host.ui.toast(res.reason ?? '现在无法休息。', { kind: 'warn', durationMs: 2000 });
          return;
        }
        this.player.hp = this.run.player.hp;
        this.player.stamina = this.run.player.stamina;
        this.host.audio.playSfx(sfxName('save'), { volume: 0.55 });
        this.host.ui.toast(`休息片刻：生命 +${Math.round(res.hpGain)}，体力回满。`, { kind: 'success', durationMs: 2200 });
        refresh();
        return;
      }
      if (action.type === 'resupply') {
        const res = Eco.applyResupply(this.run, shId);
        if (!res.ok) {
          this.host.ui.toast(res.reason ?? '现在无法补给。', { kind: 'warn', durationMs: 2200 });
          return;
        }
        this.host.audio.playSfx(sfxName('supply_drop'), { volume: 0.6 });
        this.host.ui.toast('已领取安全屋补给。', { kind: 'success', durationMs: 2200 });
        refresh();
        return;
      }
      if (action.type === 'wait') {
        const opts = Prog.waitOptionsFor(this.run.chapter, this.phase, { bedLevel: Eco.baseUpgradeLevel(this.run, shId, 'bed') });
        const opt = opts.find((o) => o.to === action.to);
        if (!opt || !opt.available) {
          this.host.ui.toast(opt?.reason ?? '现在无法等待。', { kind: 'warn', durationMs: 2000 });
          return;
        }
        this.setPhase(action.to);
        this.playTime += 30;
        this.run.timeSec = Math.round(this.playTime);
        for (const d of this.dinos) {
          if (d.dead) continue;
          d.aggroT = 0;
          d.lastSeenT = 0;
          d.windupT = 0;
          d.state = d.behavior === 'patrol' ? 'patrol' : 'idle';
          d.anim = 'idle';
        }
        this.host.ui.toast(action.to === 'dusk' ? '你在安全屋等到黄昏。风暴正在逼近。' : '你在安全屋等到天亮。', { kind: 'info', durationMs: 2600 });
        this.host.audio.playSfx(sfxName('save'), { volume: 0.5 });
        refresh();
        return;
      }
      if (action.type === 'upgrade') {
        const res = Eco.applyUpgrade(this.run, shId, action.upgradeId);
        if (!res.ok) {
          this.host.ui.toast(res.reason ?? '无法升级。', { kind: 'warn', durationMs: 2200 });
          return;
        }
        this.host.audio.playSfx(sfxName('upgrade'), { volume: 0.7 });
        this.host.ui.toast(`设施升级：${UPGRADES[action.upgradeId].name} Lv.${res.level}`, { kind: 'success', durationMs: 2600 });
        refresh();
        return;
      }
      if (action.type === 'craft') {
        const res = Eco.craft(this.run, action.recipeId, shId, { rng: this.rng, passive: this.character === 'malcolm' });
        if (!res.ok) {
          this.host.ui.toast(res.reason ?? '无法制作。', { kind: 'warn', durationMs: 2200 });
          return;
        }
        const recipe = RECIPES.find((r) => r.id === action.recipeId);
        this.host.audio.playSfx(sfxName('craft'), { volume: 0.66 });
        const outName = recipe ? (recipe.output.item === 'syringe' ? '应急针' : (CONSUMABLES as Record<string, { name: string }>)[recipe.output.item]?.name ?? recipe.output.item) : '物品';
        this.host.ui.toast(`制作完成：${outName}${res.savedMaterial ? '（混沌理论省下 1 份材料）' : ''}`, { kind: 'success', durationMs: 2200 });
        refresh();
        return;
      }
    } catch (err) {
      this.host.ui.toast('操作失败，请重试。', { kind: 'warn', durationMs: 2000 });
      void err;
    }
  }

  private closeBaseExternal(): void {
    this.closeBase();
  }

  private persist(checkpoint: RunSave['checkpoint'], quiet = false): void {
    this.run.player.x = this.player.x;
    this.run.player.y = this.player.y;
    this.run.player.facing = this.player.facing;
    this.run.player.hp = Math.max(0, Math.round(this.player.hp * 10) / 10);
    this.run.player.stamina = Math.max(0, Math.round(this.player.stamina * 10) / 10);
    this.run.player.battery = Math.max(0, Math.round(this.player.battery * 10) / 10);
    this.run.player.flashlightOn = this.flashOn;
    this.run.phase = this.phase;
    this.run.timeSec = Math.round(this.playTime);
    this.run.explored = encodeBits(this.exploredBits, this.exploredCols * this.exploredRows);
    this.run.stats.damageTaken = Math.round(this.run.stats.damageTaken * 10) / 10;
    try {
      this.run.stats.npcsRescued = Eco.rescueCount(this.run);
    } catch {
      /* ignore */
    }
    this.run.checkpoint = checkpoint;
    if (!quiet) this.host.saveRun(this.run, checkpoint);
    else this.host.saveRun(this.run, checkpoint);
  }

  /* ------------------------------ HUD & models ---------------------------- */

  private buildHelp(): HelpModel {
    const t = this.content.tutorial;
    return {
      controls: t.controls.map((c) => ({ ...c })),
      touchControls: t.touchControls.map((c) => ({ ...c })),
      tips: [...t.tips],
      sections: t.sections.map((s) => ({ title: s.title, body: [...s.body] })),
    };
  }

  private buildInventory(): InventoryModel {
    const w = this.run.weapons;
    const weapons: InventoryModel['weapons'] = [];
    const addWeapon = (slot: 'primary1' | 'primary2' | 'tool') => {
      const row = w[slot];
      if (slot === 'tool') {
        const t = TOOLS[w.tool];
        weapons.push({ slot, name: t.name, detail: `${t.enName} · ${t.desc}`, icon: t.icon, equipped: w.active === slot });
        return;
      }
      const s = row as { id: WeaponId; mag: number } | null;
      if (!s) return;
      const def = WEAPONS[s.id];
      const reserve = def.ammoId ? this.run.reserve[def.ammoId] ?? 0 : 0;
      weapons.push({ slot, name: def.name, detail: `${def.enName} · 弹匣 ${s.mag}/${def.magSize} · 备弹 ${reserve}/${def.reserveMax}`, icon: def.icon, equipped: w.active === slot });
    };
    addWeapon('primary1');
    addWeapon('primary2');
    addWeapon('tool');
    const ammo = (Object.keys(AMMO) as AmmoId[]).map((id) => ({ name: AMMO[id].name, count: this.run.reserve[id] ?? 0, icon: AMMO[id].icon }));
    const consumables = (Object.keys(CONSUMABLES) as ConsumableId[]).map((id) => ({
      id, name: CONSUMABLES[id].name, count: this.run.inventory[id] ?? 0, desc: CONSUMABLES[id].desc, icon: CONSUMABLES[id].icon,
    }));
    const materials = (Object.keys(MATERIALS) as MaterialId[]).map((id) => ({
      id, name: MATERIALS[id].name, count: this.run.materials[id] ?? 0, desc: MATERIALS[id].desc, icon: MATERIALS[id].icon,
    }));
    return { weapons, ammo, consumables, materials, syringes: { current: this.run.syringes, cap: this.run.syringeCap } };
  }

  private buildCodex(): PauseModel['codex'] {
    const meta = this.host.getMeta();
    const readArchives = new Set([...(meta.codex.archives ?? []), ...this.run.archives]);
    const readLogs = new Set([...(meta.codex.logs ?? []), ...this.run.logs]);
    const archives = this.content.archives.map((a) => ({ id: a.id, title: a.title, chapter: a.chapter, source: a.source }));
    const logs = this.content.logs.filter((l) => readLogs.has(l.id)).map((l) => ({ id: l.id, title: l.title, chapter: l.chapter, body: [...l.body] }));
    const endings = this.content.endings.map((e) => ({
      key: `${e.character}:${e.tier}`, title: e.title, character: CHARACTERS[e.character].name,
      tier: e.tier, unlocked: !!meta.endings[e.character]?.[e.tier],
    }));
    const statusLabel: Record<NpcStatus, string> = {
      unknown: '未接触', met: '已接触', rescued: '已获救', left: '已离开', missing: '失联',
    };
    const npcs = (Object.keys(this.content.npcs) as NpcId[]).map((id) => {
      const def = this.content.npcs[id];
      const st = this.run.npcs?.[id];
      const status = st?.status ?? 'unknown';
      return { id, name: def.name, role: def.role, status: statusLabel[status] ?? status, note: status === 'rescued' ? def.bonus : undefined };
    });
    return { archives, logs, endings, npcs };
  }

  private buildQuestLog(): PauseModel['quests'] {
    const tracked = typeof this.run.flags?.trackedQuest === 'string' ? this.run.flags.trackedQuest : null;
    const makeItem = (q: SideQuestDef, status: 'active' | 'done' | 'failed' | 'missed'): QuestLogItem => {
      const st = this.run.sideQuests[q.id];
      const cur = st?.status === 'active' ? st.step : -1;
      return {
        id: q.id, title: q.title, giverName: this.content.npcs[q.giver]?.name, summary: q.summary,
        tracked: tracked === q.id, failed: status === 'failed', missed: status === 'missed',
        steps: q.steps.map((s, i) => ({ text: s.text, done: status === 'done' || i < cur, current: status === 'active' && i === cur })),
      };
    };
    const active: QuestLogItem[] = [];
    const done: QuestLogItem[] = [];
    const failed: QuestLogItem[] = [];
    const missed: QuestLogItem[] = [];
    for (const q of this.content.sideQuests) {
      if (q.chapter !== this.run.chapter) continue;
      const st = this.run.sideQuests?.[q.id];
      if (!st) continue;
      if (st.status === 'active') active.push(makeItem(q, 'active'));
      else if (st.status === 'done') done.push(makeItem(q, 'done'));
      else if (st.status === 'failed') failed.push(makeItem(q, 'failed'));
      else if (st.status === 'missed') missed.push(makeItem(q, 'missed'));
    }
    return { active, done, failed, missed, trackedId: tracked };
  }

  private questStepTargetPos(q: SideQuestDef, stepIndex: number): { x: number; y: number } | null {
    const step = q.steps[stepIndex];
    if (!step) return null;
    if (step.kind === 'talk') {
      const n = this.interactables.find((i) => i.id === `npc:${step.target.replace(/^talk:/, '')}`);
      return n ? { x: n.x, y: n.y } : null;
    }
    const it = this.map.interactables.find((i) => i.id === step.target);
    if (it) return { x: it.x, y: it.y };
    return null;
  }

  private buildMapModel(): MapModel {
    const col = EXPLORE_CELL;
    const markers: MapMarkerModel[] = [];
    const p = this.player;
    const step = this.currentMainStep();
    if (step) {
      const t = this.currentMainTarget();
      if (t) markers.push({ x: t.x, y: t.y, kind: 'objective', label: step.title, discovered: true });
    }
    for (const sh of this.map.safehouses) {
      markers.push({ x: sh.doorX ?? sh.x, y: sh.doorY ?? sh.y, kind: 'safehouse', label: sh.name, discovered: true });
    }
    const tracked = typeof this.run.flags?.trackedQuest === 'string' ? this.run.flags.trackedQuest : null;
    for (const q of this.content.sideQuests) {
      if (q.chapter !== this.run.chapter) continue;
      const st = this.run.sideQuests?.[q.id];
      const giver = this.map.npcs.find((n) => n.id === q.giver);
      if ((!st || st.status === 'offered') && giver) {
        markers.push({ x: giver.x, y: giver.y, kind: 'quest', label: `${q.title}（可接取）`, discovered: true });
      } else if (st?.status === 'active') {
        const t = this.questStepTargetPos(q, st.step);
        if (t) markers.push({ x: t.x, y: t.y, kind: 'quest', label: q.title, discovered: true });
      }
    }
    for (const id of this.run.discovered) {
      if (id.startsWith('archive:') || id.startsWith('log:') || id.startsWith('node:') || id.startsWith('sq:')) {
        const it = this.map.interactables.find((x) => x.id === id);
        if (!it) continue;
        if (id.startsWith('archive:')) {
          const a = this.content.archives.find((x) => x.id === id.slice('archive:'.length));
          if (a && !this.run.archives.includes(a.id)) markers.push({ x: it.x, y: it.y, kind: 'cache', label: `档案：${a.title}`, discovered: true });
        } else if (id.startsWith('log:')) {
          const l = this.content.logs.find((x) => x.id === id);
          if (l && !this.run.logs.includes(l.id)) markers.push({ x: it.x, y: it.y, kind: 'cache', label: `日志：${l.title}`, discovered: true });
        } else if (id.startsWith('node:')) {
          if (!this.run.nodes.includes(id) && id.split(':')[1] === this.character) {
            const n = this.content.nodes.find((x) => x.id === id);
            if (n) markers.push({ x: it.x, y: it.y, kind: 'quest', label: `专属：${n.title}`, discovered: true });
          }
        } else if (id.startsWith('sq:')) {
          const q = this.content.sideQuests.find((item) => item.steps.some((s) => s.target === id));
          if (q && this.run.sideQuests?.[q.id]?.status === 'active') {
            const cur = q.steps[this.run.sideQuests[q.id].step];
            if (cur?.target === id) markers.push({ x: it.x, y: it.y, kind: 'quest', label: q.title, discovered: true });
          }
        }
      } else if (id.startsWith('cache:')) {
        const c = this.map.caches.find((x) => x.id === id.slice('cache:'.length));
        if (c && this.pickups.some((pk) => pk.id === `cache:${c.id}`)) {
          markers.push({ x: c.x, y: c.y, kind: 'cache', label: c.label ?? '补给', discovered: true });
        }
      } else if (id.startsWith('nest:')) {
        const n = this.map.nests.find((x) => `nest:${x.id}` === id);
        if (n) markers.push({ x: n.x, y: n.y, kind: 'nest', label: n.label, discovered: true });
      } else if (id.startsWith('npc:')) {
        const n = this.interactables.find((i) => i.id === id);
        const def = this.content.npcs[id.slice('npc:'.length) as NpcId];
        if (n && def) markers.push({ x: n.x, y: n.y, kind: 'npc', label: def.name, discovered: true });
      }
    }
    const trex = this.dinos.find((d) => d.species === 'trex' && !d.dead && d.active);
    if (trex && (Prog.radioIntelLevel(this.run) >= 3 || this.time < this.senseUntil || trex.aggroT > 0)) {
      markers.push({ x: trex.x, y: trex.y, kind: 'trex', label: '霸王龙活动区', discovered: true });
    }
    return {
      regionId: this.run.region, title: this.map.title, width: this.map.width, height: this.map.height,
      player: { x: p.x, y: p.y, facing: p.aim },
      markers,
      explored: { cell: col, cols: this.exploredCols, rows: this.exploredRows, bits: encodeBits(this.exploredBits, this.exploredCols * this.exploredRows) },
    };
  }

  private buildPauseModel(): PauseModel {
    const meta = this.host.getMeta();
    const step = this.currentMainStep();
    const steps = MAIN_STEPS[this.run.chapter];
    const checkpointLabel = this.run.checkpoint === 'safehouse' ? '安全屋自动存档' : this.run.checkpoint === 'end' ? '章节完成存档' : '章节开始存档';
    return {
      character: this.character, characterName: CHARACTERS[this.character].name, difficulty: this.difficulty,
      chapter: this.run.chapter, regionTitle: this.map.title, settings: this.host.getSettings(),
      saveInfo: { checkpoint: checkpointLabel, savedAt: this.run.savedAt, playTime: Eco.formatPlayTime(this.run.timeSec) },
      map: this.buildMapModel(),
      objectives: {
        mainTitle: step?.title ?? '章节完成', mainDetail: step?.detail ?? '前往下一区域。',
        index: Math.min(this.run.mainStep, steps.length), total: steps.length,
      },
      quests: this.buildQuestLog(),
      codex: this.buildCodex(),
      inventory: this.buildInventory(),
      help: this.buildHelp(),
      meta: { endingCount: Object.values(meta.endings).reduce((a, b) => a + (b.dawn ? 1 : 0) + (b.survivor ? 1 : 0), 0), archiveCount: meta.codex.archives?.length ?? 0 },
    };
  }

  private clockText(): string {
    const info = PHASE_INFO[this.phase] ?? PHASE_INFO.day;
    const total = Math.round(info.clockBase + Math.min(150, this.playTime / 8));
    const minutes = ((total % 1440) + 1440) % 1440;
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  }

  private buildHud(): HudModel {
    const p = this.player;
    const w = this.run.weapons;
    const slot = w.active;
    let hudWeapon: HudWeapon;
    let activeId: WeaponId;
    if (slot === 'tool') {
      const t = TOOLS[w.tool];
      activeId = w.tool as unknown as WeaponId;
      hudWeapon = { slot, id: activeId, name: t.name, icon: t.icon, mag: 0, magSize: 0, reserve: 0, reloading: false, isTool: true };
    } else {
      const s = (slot === 'primary1' ? w.primary1 : w.primary2)!;
      const def = WEAPONS[s.id];
      activeId = s.id;
      hudWeapon = {
        slot, id: s.id, name: def.name, icon: def.icon, mag: s.mag, magSize: def.magSize,
        reserve: def.ammoId ? this.run.reserve[def.ammoId] ?? 0 : 0, reloading: p.reloading, isTool: false,
      };
    }
    const others: HudModel['otherWeapons'] = [];
    if (w.primary1) others.push({ slot: 'primary1', id: w.primary1.id, name: WEAPONS[w.primary1.id].name, icon: WEAPONS[w.primary1.id].icon, active: w.active === 'primary1' });
    if (w.primary2) others.push({ slot: 'primary2', id: w.primary2.id, name: WEAPONS[w.primary2.id].name, icon: WEAPONS[w.primary2.id].icon, active: w.active === 'primary2' });
    others.push({ slot: 'tool', id: w.tool as unknown as WeaponId, name: TOOLS[w.tool].name, icon: TOOLS[w.tool].icon, active: w.active === 'tool' });
    const step = this.currentMainStep();
    const objPos = this.currentMainTarget();
    const objective = step && objPos ? {
      title: step.title, detail: step.detail, index: Math.min(this.run.mainStep, MAIN_STEPS[this.run.chapter].length),
      total: MAIN_STEPS[this.run.chapter].length, distance: Math.round(dist(objPos.x, objPos.y, p.x, p.y)),
    } : undefined;
    const trackedId = typeof this.run.flags?.trackedQuest === 'string' ? this.run.flags.trackedQuest : null;
    let trackedQuest: HudModel['trackedQuest'] = null;
    if (trackedId) {
      const q = this.content.sideQuests.find((x) => x.id === trackedId);
      const st = this.run.sideQuests?.[trackedId];
      if (q && st?.status === 'active') {
        const s = q.steps[st.step];
        const t = this.questStepTargetPos(q, st.step);
        trackedQuest = { title: q.title, stepText: s?.text ?? '', distance: t ? Math.round(dist(t.x, t.y, p.x, p.y)) : undefined };
      }
    }
    // danger & markers
    let dangerLevel = 0;
    let nearestChase: DinoRuntime | null = null;
    let bestChaseDist = Infinity;
    let trexAggro: DinoRuntime | null = null;
    const chasing = this.dinos.filter((d) => d.active && !d.dead && d.aggroT > 0 && dist(d.x, d.y, p.x, p.y) < 800);
    for (const d of chasing) {
      const dd = dist(d.x, d.y, p.x, p.y);
      dangerLevel = Math.max(dangerLevel, clamp01(1 - dd / 800));
      if (dd < bestChaseDist) {
        bestChaseDist = dd;
        nearestChase = d;
      }
      if (d.species === 'trex') trexAggro = d;
    }
    if (dangerLevel > 0) dangerLevel = Math.max(dangerLevel, this.dangerValue * 0.85);
    const danger = chasing.length ? {
      level: Math.round(dangerLevel * 100) / 100, chasing: true,
      label: trexAggro ? '被霸王龙追猎' : '被恐龙追猎',
      direction: nearestChase ? Math.atan2(nearestChase.y - p.y, nearestChase.x - p.x) : undefined,
    } : null;
    const boss = trexAggro && !trexAggro.dead ? {
      name: DINOS.trex.name, hp: Math.round(trexAggro.hp), maxHp: trexAggro.maxHp, enraged: trexAggro.hp / trexAggro.maxHp < 0.45,
    } : null;
    const markers: HudMarker[] = [];
    const pushMarker = (kind: HudMarker['kind'], x: number, y: number, label?: string) => {
      const dx = x - p.x;
      const dy = y - p.y;
      let rel = Math.atan2(dy, dx) + Math.PI / 2;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      markers.push({ kind, angle: rel, distance: Math.round(Math.hypot(dx, dy)), label });
    };
    if (objPos) pushMarker('objective', objPos.x, objPos.y, step?.title);
    for (const sh of this.map.safehouses) {
      const d = dist(sh.doorX ?? sh.x, sh.doorY ?? sh.y, p.x, p.y);
      if (d < 1700) pushMarker('safehouse', sh.doorX ?? sh.x, sh.doorY ?? sh.y, sh.name);
    }
    if (trackedId) {
      const q = this.content.sideQuests.find((x) => x.id === trackedId);
      const st = this.run.sideQuests?.[trackedId];
      if (q && st?.status === 'active') {
        const t = this.questStepTargetPos(q, st.step);
        if (t) pushMarker('quest', t.x, t.y, q.title);
      }
    }
    if (trexAggro || Prog.radioIntelLevel(this.run) >= 3 || this.time < this.senseUntil) {
      const trex = trexAggro ?? this.dinos.find((d) => d.species === 'trex' && !d.dead && d.active);
      if (trex && dist(trex.x, trex.y, p.x, p.y) < (trexAggro ? 1400 : 1000)) pushMarker('trex', trex.x, trex.y, '霸王龙');
    }
    const radioCur = this.radioQueue.length && this.radioActive ? this.radioQueue[0] : null;
    const safe = this.nearestSafehouseDist(p.x, p.y);
    const eventBanner = this.banner && this.time < this.banner.until ? { title: this.banner.title, detail: this.banner.detail, kind: this.banner.kind } : null;
    const hint = this.playTime < 24
      ? (this.isTouchDevice() ? '左摇杆移动 · 右摇杆瞄准/开火 · 靠近目标按交互键 · 暂停键打开菜单' : 'WASD 移动 · 鼠标瞄准/左键射击 · E 交互 · Space 闪避 · Q 切枪 · R 换弹 · F 手电 · H 医疗包 · X 技能')
      : null;
    return {
      character: this.character, difficulty: this.difficulty, chapter: this.run.chapter, regionTitle: this.map.title,
      time: { phase: this.phase, label: (PHASE_INFO[this.phase] ?? PHASE_INFO.day).label, clock: this.clockText() },
      hp: Math.max(0, Math.round(p.hp)), maxHp: MAX_HP_PLAYER,
      stamina: Math.max(0, Math.round(p.stamina)), maxStamina: STAMINA_MAX,
      syringes: this.run.syringes, syringeCap: this.run.syringeCap,
      medkits: this.run.inventory.medkit ?? 0, batteries: this.run.inventory.battery ?? 0,
      decoys: this.run.inventory.decoy ?? 0, traps: this.run.inventory.trap ?? 0,
      weapon: hudWeapon, otherWeapons: others,
      skill: { name: CHARACTERS[this.character].skillName, icon: `skill:${this.character}`, cooldown: Math.round(this.skillCd * 10) / 10, cooldownMax: this.skillMax, ready: this.skillCd <= 0.02 },
      flashlight: { on: this.flashOn && p.battery > 0, battery: Math.round(p.battery) },
      objective, trackedQuest, radio: radioCur ? { speaker: radioCur.speaker, text: radioCur.text } : null,
      prompt: this.prompt ? { text: this.prompt.text, key: this.prompt.key } : null,
      danger, boss,
      markers,
      safehouse: { inRange: !!safe && safe.d < 300, name: safe?.name, inSafehouse: this.baseOpen },
      hidden: p.hidden, aiming: p.aimActive, hurtFlash: Math.round(clamp01(this.hurtValue) * 100) / 100,
      eventBanner, touch: this.isTouchDevice() || (typeof location !== 'undefined' && /[?&]touch=1/.test(location.search)),
      aimAssist: this.host.getSettings().aimAssist,
      location: this.map.title, controlsHint: hint,
    };
  }

  private pushHud(): void {
    if (!this.running || this.ended) return;
    if (this.host.ui.getModal() !== 'none' && !this.baseOpen) return;
    this.host.ui.setHud(this.buildHud());
  }

  /* -------------------------------- render -------------------------------- */

  private buildScene(dt: number): RenderScene {
    const p = this.player;
    const w = this.run.weapons;
    let activeWeaponId: WeaponId;
    if (w.active === 'tool') activeWeaponId = w.tool as unknown as WeaponId;
    else activeWeaponId = (w.active === 'primary1' ? w.primary1 : w.primary2)?.id ?? 'pistol';
    const actors: RenderActor[] = [];
    const moving = p.moving && !p.dodging;
    const meleeOn = p.meleeT > 0;
    const firingNow = this.input.isFiring();
    const pFacing = p.aimActive || firingNow ? p.aim : p.facing;
    const pAnim: AnimName = p.dodging ? 'dodge' : meleeOn ? 'melee' : moving ? 'run' : 'idle';
    // ---- player presentation-only motion (input stays instant; these are visual offsets only) ----
    let pVisX = p.x;
    let pVisY = p.y;
    let pLean = 0;
    let pBob = 0;
    let pSquash = 1;
    {
      const targetBlend = moving || p.dodging ? 1 : 0;
      const blend = clamp(p.moveBlend, 0, 1);
      pSquash += clamp(targetBlend - blend, -1, 1) * 0.065;
      if (moving) {
        const nx = clamp(p.vx / Math.max(1, PLAYER_SPRINT_SPEED), -1, 1);
        pLean += -nx * (p.sprinting ? 0.12 : 0.08);
        pBob += Math.abs(Math.sin(this.time * (p.sprinting ? 13.4 : 8.4))) * (p.sprinting ? 3.4 : 2.3);
      }
      if (p.dodging) {
        const de = clamp01(p.dodgeT / Math.max(0.001, p.dodgeMaxT));
        pLean += -clamp(p.dodgeDx, -1, 1) * (0.1 + 0.08 * de);
        pSquash *= 1 + 0.035 * de;
      }
      const aimingNow = p.aimActive || firingNow || p.reloading;
      if (aimingNow && !p.dodging && !meleeOn) {
        pLean += clamp(Math.sin(p.aim), -1, 1) * 0.04;
        if (!moving) {
          pBob += Math.sin(this.time * 1.9 + 0.4) * 1.15;
          pLean += Math.sin(this.time * 1.45) * 0.014;
        }
      }
      if (p.recoilT > 0) {
        const k = clamp01(p.recoilT / 0.13);
        pVisX -= Math.cos(p.aim) * p.recoilKick * 0.9 * k;
        pVisY -= Math.sin(p.aim) * p.recoilKick * 0.9 * k;
        pLean += Math.cos(p.aim) * 0.055 * k;
      }
      if (p.meleeLungeT > 0) {
        const t = 1 - clamp01(p.meleeLungeT / 0.16);
        const l = Math.sin(t * Math.PI) * 13;
        pVisX += p.meleeDx * l;
        pVisY += p.meleeDy * l;
        pLean += -Math.cos(p.aim) * 0.11 * Math.sin(t * Math.PI);
      }
      if (p.hurtT > 0) {
        const ht = clamp01(p.hurtT / 0.6);
        pLean += Math.sin(this.time * 46) * 0.045 * ht;
        pVisX -= Math.cos(p.facing) * 4 * ht;
        pVisY -= Math.sin(p.facing) * 4 * ht;
      }
      if (!moving && !p.dodging && !meleeOn) {
        pBob += Math.sin(this.time * 1.7) * 0.7;
      }
    }
    actors.push({
      id: 'player', kind: 'hero', charId: this.character, x: pVisX, y: pVisY,
      facing: pFacing,
      anim: pAnim, animT: p.dodging ? Math.max(0, p.dodgeMaxT - p.dodgeT) : meleeOn ? Math.max(0, 0.24 - p.meleeT) : this.time,
      aiming: !p.dodging && !meleeOn && p.hp > 0 && (p.aimActive || firingNow || p.reloading),
      weaponId: activeWeaponId, alpha: p.hidden ? 0.62 : 1, dead: p.hp <= 0,
      lean: pLean, bob: pBob, squash: Math.max(0.86, Math.min(1.14, pSquash)),
    });
    // Dodge afterimages (render-only actors, never read by gameplay).
    for (const g of this.ghosts) {
      const k = clamp01(g.ttl / Math.max(0.001, g.max));
      actors.push({
        id: g.id, kind: 'hero', charId: this.character, x: g.x, y: g.y - 0.5, facing: g.facing,
        anim: 'dodge', animT: 0.08, alpha: 0.38 * k, weaponId: activeWeaponId, noShadow: true, ghost: true,
      });
    }
    for (const npc of this.map.npcs) {
      const it = this.interactables.find((i) => i.id === `npc:${npc.id}`);
      if (!it || !it.active) continue;
      const near = dist(it.x, it.y, p.x, p.y) < 180;
      actors.push({
        id: `npc:${npc.id}`, kind: 'npc', npcId: npc.id, x: it.x, y: it.y,
        facing: near ? Math.atan2(p.y - it.y, p.x - it.x) : (npc.facing ?? 0), anim: 'idle', animT: this.time + (npc.x % 3),
      });
    }
    for (const d of this.dinos) {
      if (!d.active && !d.dead) continue;
      if (d.dead && d.corpseT > 60) continue;
      let dVisX = d.x;
      let dVisY = d.y;
      let dLean = 0;
      let dBob = 0;
      let dSquash = 1;
      if (d.dead) {
        const fall = clamp01(d.corpseT / 0.28);
        dSquash = 1 - 0.06 * fall;
      } else if (d.state === 'sedated') {
        dLean = Math.sin(this.time * 1.3 + d.x * 0.01) * 0.012;
        dBob += Math.sin(this.time * 1.2 + d.x * 0.01) * (d.species === 'trex' ? 2.0 : 0.8);
      } else if (d.state === 'stunned') {
        dLean = Math.sin(this.time * 32) * 0.035;
      } else {
        dLean = d.turnVis;
        if (d.anim === 'run' || d.anim === 'walk') {
          const freq = d.species === 'trex' ? 3.1 : d.species === 'raptor' ? 9.4 : d.species === 'dilophosaurus' ? 7.8 : d.species === 'triceratops' ? 5.6 : 4.6;
          const amp = d.species === 'trex' ? 5.2 : d.species === 'raptor' ? 2.4 : d.species === 'triceratops' ? 3.2 : d.species === 'brachiosaurus' ? 2.0 : 2.2;
          dBob += Math.abs(Math.sin(this.time * freq + d.x * 0.012)) * amp;
        } else if (d.anim === 'idle') {
          dBob += Math.sin(this.time * 1.8 + d.x * 0.02) * (d.species === 'trex' ? 1.6 : 0.8);
        }
        if (d.lungeVis > 0.001) {
          dVisX += d.lungeDx * d.lungeDist * d.lungeVis;
          dVisY += d.lungeDy * d.lungeDist * d.lungeVis;
          const amt = d.lungeDist >= 0 ? d.lungeVis : -d.lungeVis;
          dLean += -Math.cos(d.facing) * 0.075 * amt;
        }
        if (d.windupT > 0) dSquash -= 0.05;
        if (d.flinch > 0.01) {
          const f = d.flinch * (d.species === 'trex' ? 5 : 9);
          dVisX -= Math.cos(d.facing) * f;
          dVisY -= Math.sin(d.facing) * f;
          dLean += Math.cos(d.facing) * 0.07 * d.flinch;
        }
      }
      actors.push({
        id: d.id, kind: 'dino', species: d.species, x: dVisX, y: dVisY, facing: d.facing,
        anim: d.dead ? 'death' : (d.anim === 'death' ? 'death' : d.anim), animT: d.dead ? d.corpseT : d.animT,
        dead: d.dead, sedated: !d.dead && d.sedatedUntil > this.time, hitFlash: d.hitFlash,
        lean: dLean, bob: dBob, squash: Math.max(0.86, Math.min(1.14, dSquash)),
      });
    }
    const pickups: RenderPickup[] = this.pickups.map((pk) => ({
      id: pk.id, x: pk.x, y: pk.y, kind: pk.kind === 'weapon' ? 'weapon' : pk.kind === 'ammo' ? 'ammo' : pk.kind === 'material' ? 'material' : 'supplies',
      icon: pk.icon, label: pk.label,
      highlight: pk.kind === 'weapon' || pk.label.includes('空投') || pk.label.includes('求救'),
    }));
    const markers: RenderMarker[] = [];
    const step = this.currentMainStep();
    const objPos = this.currentMainTarget();
    if (step && objPos) markers.push({ id: 'obj', x: objPos.x, y: objPos.y, kind: 'objective', label: step.title, pulsing: true });
    const trackedId = typeof this.run.flags?.trackedQuest === 'string' ? this.run.flags.trackedQuest : null;
    if (trackedId) {
      const q = this.content.sideQuests.find((x) => x.id === trackedId);
      const st = this.run.sideQuests?.[trackedId];
      if (q && st?.status === 'active') {
        const t = this.questStepTargetPos(q, st.step);
        if (t) markers.push({ id: `track:${q.id}`, x: t.x, y: t.y, kind: 'quest', label: q.title });
      }
    }
    for (const sh of this.map.safehouses) {
      if (dist(sh.doorX ?? sh.x, sh.doorY ?? sh.y, p.x, p.y) < 1200) {
        markers.push({ id: `sh:${sh.id}`, x: sh.doorX ?? sh.x, y: sh.doorY ?? sh.y, kind: 'safehouse', label: sh.name, dim: true });
      }
    }
    for (const id of this.run.discovered) {
      if (id.startsWith('archive:') || id.startsWith('log:') || id.startsWith('node:')) {
        if (this.run.archives.includes(id.slice('archive:'.length)) || this.run.logs.includes(id)) continue;
        if (id.startsWith('node:') && id.split(':')[1] !== this.character) continue;
        const it = this.map.interactables.find((x) => x.id === id);
        if (!it || dist(it.x, it.y, p.x, p.y) > 850) continue;
        if (id.startsWith('node:')) {
          if (this.run.nodes.includes(id)) continue;
          markers.push({ id, x: it.x, y: it.y, kind: 'node', label: this.content.nodes.find((n) => n.id === id)?.title });
        } else {
          markers.push({ id, x: it.x, y: it.y, kind: id.startsWith('archive:') ? 'archive' : 'log', label: '' });
        }
      } else if (id.startsWith('nest:')) {
        const n = this.map.nests.find((x) => `nest:${x.id}` === id);
        if (n && dist(n.x, n.y, p.x, p.y) < 1400) markers.push({ id, x: n.x, y: n.y, kind: 'nest', label: n.label, dim: true });
      } else if (id.startsWith('npc:')) {
        const it = this.interactables.find((i) => i.id === id);
        if (it && it.active && dist(it.x, it.y, p.x, p.y) < 900) {
          const npc = this.content.npcs[id.slice('npc:'.length) as NpcId];
          markers.push({ id, x: it.x, y: it.y, kind: 'npc', label: npc?.name });
        }
      }
    }
    // quest givers / targets
    for (const q of this.content.sideQuests) {
      if (q.chapter !== this.run.chapter) continue;
      const st = this.run.sideQuests?.[q.id];
      if (!st) {
        const giver = this.map.npcs.find((n) => n.id === q.giver);
        if (giver && dist(giver.x, giver.y, p.x, p.y) < 1100) markers.push({ id: `offer:${q.id}`, x: giver.x, y: giver.y, kind: 'quest', label: q.title, dim: true });
      } else if (st.status === 'active') {
        const t = this.questStepTargetPos(q, st.step);
        if (t && dist(t.x, t.y, p.x, p.y) < 1100) markers.push({ id: `q:${q.id}`, x: t.x, y: t.y, kind: 'quest', label: q.title });
      }
    }
    const trex = this.dinos.find((d) => d.species === 'trex' && !d.dead && d.active);
    if (trex && (trex.aggroT > 0 || this.time < this.senseUntil || Prog.radioIntelLevel(this.run) >= 3)) {
      if (dist(trex.x, trex.y, p.x, p.y) < 1500) markers.push({ id: 'trex', x: trex.x, y: trex.y, kind: 'trex', label: '霸王龙', pulsing: trex.aggroT > 0 });
    }
    const lights: RenderDynamicLight[] = [];
    for (const l of this.timedLights) {
      if (l.ttl > 0) lights.push({ x: l.x, y: l.y, radius: l.radius, color: l.color, intensity: l.intensity, flicker: l.flicker });
    }
    for (const sh of this.map.safehouses) {
      const lvl = Eco.baseUpgradeLevel(this.run, sh.id, 'lights');
      if (lvl >= 1) {
        let r = 520;
        if (lvl >= 2) r *= 1.3;
        if (lvl >= 3) r *= 1.2;
        lights.push({ x: sh.doorX ?? sh.x, y: (sh.doorY ?? sh.y) - 30, radius: r, color: '#ffb45a', intensity: 0.92, flicker: 0.06 });
      }
    }
    let zoom = (PHASE_INFO[this.phase] ?? PHASE_INFO.day).zoom;
    let camX: number | undefined;
    let camY: number | undefined;
    // Boss framing: when a T-Rex is actively hunting nearby, pull the camera toward it and
    // zoom out a little so its full body and the player stay in frame.
    let bossNear: DinoRuntime | null = null;
    let bossDist = Infinity;
    for (const d of this.dinos) {
      if (d.species !== 'trex' || d.dead || !d.active || d.aggroT <= 0) continue;
      const dd = dist(d.x, d.y, p.x, p.y);
      if (dd < bossDist) {
        bossDist = dd;
        bossNear = d;
      }
    }
    if (bossNear && bossDist < 760) {
      const t = clamp01(1 - bossDist / 760);
      zoom = Math.round(zoom * (1 + 0.7 * t));
      camX = p.x + (bossNear.x - p.x) * 0.52 * t;
      camY = p.y + (bossNear.y - 240 - p.y) * 0.85 * t;
    }
    const env: RenderEnv = {
      phase: this.phase, darkness: this.darkness, rain: this.rainNow, storm: this.stormNow,
      interior: !!this.map.atmosphere?.interior, visibility: 285 * (Eco.nightVisionRadiusMul(this.run) || 1),
      flashlightOn: this.flashOn && p.battery > 0 && this.darkness > 0.18,
      flashlightRange: 600, flash: this.flash, hurt: clamp01(this.hurtValue), danger: clamp01(this.dangerValue),
      zoom, powerOut: this.powerOutT > 0, camX, camY, camKickX: this.kickX, camKickY: this.kickY,
    };
    return {
      map: this.map, dt, time: this.time, env,
      player: {
        x: p.x, y: p.y, facing: p.aimActive || this.input.isFiring() ? p.aim : p.facing, aim: p.aim,
        aiming: p.aimActive || this.input.isFiring() || p.reloading, hidden: p.hidden, weaponId: activeWeaponId,
        moving, sprinting: p.sprinting, anim: pAnim, animT: this.time,
      },
      actors, pickups, markers, lights, decals: this.decals, effects: this.effects,
      hiddenProps: this.hiddenProps,
    };
  }

  private render(dt: number): void {
    if (!this.running) return;
    try {
      this.renderer.render(this.buildScene(dt));
    } catch (err) {
      if (!this.renderErrorLogged) {
        this.renderErrorLogged = true;
        console.error('[v2 engine] render error', err);
      }
    }
  }
  private renderErrorLogged = false;

  /* --------------------------- public App helpers ------------------------- */

  buildPauseModelPublic(): PauseModel {
    return this.buildPauseModel();
  }
  buildBaseModelPublic(): BaseModel {
    return this.buildBaseModel();
  }
  handleBaseActionPublic(action: BaseAction): void {
    this.handleBaseAction(action);
  }
  trackQuest(id: string | null): void {
    if (id) this.flagsSet('trackedQuest', id);
    else delete this.run.flags?.trackedQuest;
    this.persist('safehouse', true);
    this.pushHud();
  }

  /* -------------------------------- debug --------------------------------- */

  getDebugState() {
    const step = this.currentMainStep();
    const w = this.run.weapons;
    const activeId = w.active === 'tool' ? w.tool : (w.active === 'primary1' ? w.primary1 : w.primary2)?.id ?? null;
    return {
      screen: 'game', character: this.character, difficulty: this.difficulty,
      chapter: this.run.chapter, region: this.run.region, phase: this.phase,
      time: { sec: Math.round(this.playTime), clock: this.clockText() },
      mainStep: this.run.mainStep,
      objective: step ? { id: step.id, title: step.title, done: false } : null,
      player: {
        x: Math.round(this.player.x), y: Math.round(this.player.y), hp: Math.round(this.player.hp),
        maxHp: MAX_HP_PLAYER, stamina: Math.round(this.player.stamina),
        syringes: this.run.syringes, syringeCap: this.run.syringeCap,
        weapon: activeId, activeSlot: w.active, reloading: this.player.reloading,
        hidden: this.player.hidden, flashlightOn: this.flashOn, battery: Math.round(this.player.battery),
        invuln: this.player.invulnT > 0,
        vx: Math.round(this.player.vx), vy: Math.round(this.player.vy),
        moveBlend: Math.round(this.player.moveBlend * 100) / 100,
        recoilT: Math.round(this.player.recoilT * 1000) / 1000,
        meleeT: Math.round(this.player.meleeT * 1000) / 1000,
      },
      motion: {
        hitStopT: Math.round(this.hitStopT * 1000) / 1000,
        slowMoT: Math.round(this.slowMoT * 1000) / 1000,
        kickX: Math.round(this.kickX * 10) / 10,
        kickY: Math.round(this.kickY * 10) / 10,
        ghosts: this.ghosts.length,
      },
      ground: { x: Math.round(this.player.x), y: Math.round(this.player.y) },
      dinos: this.dinos.filter((d) => d.active || d.dead).map((d) => ({
        id: d.id, species: d.species, x: Math.round(d.x), y: Math.round(d.y), hp: Math.round(d.hp), maxHp: d.maxHp,
        facing: Math.round(d.facing * 100) / 100,
        state: d.state, dead: d.dead, behavior: d.behavior, aggro: Math.round(d.aggroT * 10) / 10,
        sedated: d.sedatedUntil > this.time, anim: d.anim,
        windupT: Math.round(d.windupT * 1000) / 1000, attackCd: Math.round(d.attackCd * 1000) / 1000,
        turnVis: Math.round(d.turnVis * 1000) / 1000,
        lungeVis: Math.round(d.lungeVis * 1000) / 1000,
        flinch: Math.round(d.flinch * 1000) / 1000,
      })),
      archives: [...this.run.archives], logs: [...this.run.logs], nodes: [...this.run.nodes],
      sideQuests: Object.fromEntries(Object.entries(this.run.sideQuests).map(([k, v]) => [k, { status: v.status, step: v.step }])),
      npcs: this.run.npcs, events: this.run.events, kills: this.run.kills, totalKills: this.run.totalKills, trexKilled: this.run.trexKilled,
      base: this.run.bases, stats: this.run.stats,
      paused: this.paused, baseOpen: this.baseOpen, modalBusy: this.modalBusy, pendingChapterEnd: this.pendingChapterEnd,
      senseRemaining: Math.round(Math.max(0, this.senseUntil - this.time) * 100) / 100,
      skillCd: Math.round(this.skillCd * 10) / 10, skillMax: this.skillMax,
      prompt: this.prompt?.text ?? null, radio: this.radioQueue[0] ?? null,
      weapons: { primary1: w.primary1, primary2: w.primary2, tool: w.tool, active: w.active },
      reserve: this.run.reserve, inventory: this.run.inventory, materials: this.run.materials,
      syringes: this.run.syringes, explored: this.exploredBits.size, discovered: [...this.run.discovered],
      flags: { ...this.run.flags }, map: { width: this.map.width, height: this.map.height, id: this.map.id },
    };
  }

  debugTeleport(x: number, y: number): void {
    this.player.x = clamp(x, 30, this.map.width - 30);
    this.player.y = clamp(y, 30, this.map.height - 30);
    this.run.player.x = this.player.x;
    this.run.player.y = this.player.y;
    this.markExplored(this.player.x, this.player.y, 300);
    this.pushHud();
  }
  setGodMode(on: boolean): void {
    this.godMode = !!on;
  }
  debugSetGod(on: boolean): void {
    this.setGodMode(on);
  }
  async debugInteract(id: string, force = true): Promise<boolean> {
    if (id.startsWith('cache:') || id.startsWith('drop:') || id.startsWith('dropammo') || id.startsWith('rescue:')) {
      const pk = this.pickups.find((p) => p.id === id);
      if (!pk) return false;
      if (!force && dist(pk.x, pk.y, this.player.x, this.player.y) > pk.radius + 14) return false;
      if (pk.kind === 'weapon') await this.collectWeaponPickup(pk);
      else this.applyNonWeaponPickup(pk);
      return true;
    }
    const rt = this.interactables.find((i) => i.id === id || (i.kind === 'safehouse' && i.id === `safehouse:${id}`));
    if (!rt) return false;
    const info = this.promptForRuntime(rt);
    if (!info.active) return false;
    if (!force && dist(rt.x, rt.y, this.player.x, this.player.y) > (rt.radius || 92) + 16) return false;
    this.prompt = { text: info.text, key: 'E', target: rt };
    this.promptPickup = null;
    await this.handleInteract(rt);
    return true;
  }
  debugDamageDino(idOrIndex: string | number, amount: number): boolean {
    let d: DinoRuntime | undefined;
    if (typeof idOrIndex === 'number') d = this.dinos.filter((x) => x.active || x.dead)[idOrIndex];
    else d = this.dinos.find((x) => x.id === idOrIndex || x.species === idOrIndex);
    if (!d || d.dead) return false;
    this.damageDino(d, amount, { weak: false, source: 'debug' });
    return true;
  }
  debugSpawnDino(species: DinoSpecies, x: number, y: number, behavior: DinoRuntime['behavior'] = 'hunt'): string | null {
    if (!(species in DINOS)) return null;
    const d = this.addDino(species, clamp(x, 40, this.map.width - 40), clamp(y, 40, this.map.height - 40), { behavior, transient: true });
    d.active = true;
    if (behavior === 'hunt' || behavior === 'boss') {
      d.aggroT = 7;
      d.lastSeenT = this.time;
      d.lastSeenX = this.player.x;
      d.lastSeenY = this.player.y;
    }
    return d.id;
  }
  debugKillAll(): number {
    let n = 0;
    for (const d of [...this.dinos]) {
      if (d.active && !d.dead) {
        this.damageDino(d, 99999, { weak: false, source: 'debug', silent: true });
        n += 1;
      }
    }
    return n;
  }
  debugSetPhase(phase: TimePhase): void {
    this.setPhase(phase);
    this.darkness = (PHASE_INFO[phase] ?? PHASE_INFO.day).darkness;
    this.ensureBoss();
    this.pushHud();
  }
  debugCompleteMain(): boolean {
    const step = this.currentMainStep();
    if (!step) return false;
    void this.handleMain(step.id);
    return true;
  }
  debugOpenBase(id = this.map.safehouses[0]?.id ?? ''): boolean {
    if (!this.map.safehouses.some((s) => s.id === id)) return false;
    this.input.setEnabled(false);
    this.openBase(id);
    return this.baseOpen;
  }
  debugCloseBase(): void {
    this.closeBaseExternal();
  }
  debugGrantWeapon(id: WeaponId): boolean {
    const res = Eco.grantWeapon(this.run, id, { fillMag: true });
    if (!res) return false;
    Eco.switchWeapon(this.run, res.slot);
    this.pushHud();
    return true;
  }
  debugGrantItem(id: ConsumableId | 'emergency_syringe', n = 1): number {
    return Eco.addItem(this.run, id as never, n);
  }
  debugGrantMaterial(id: MaterialId, n = 5): number {
    return Eco.addMaterial(this.run, id, n);
  }
  debugAcceptQuest(id: string): boolean {
    const q = this.content.sideQuests.find((x) => x.id === id);
    if (!q) return false;
    if (!this.run.sideQuests?.[id]) Prog.offerQuest(this.run, q, this.time);
    const r = Prog.acceptQuest(this.run, q, this.time);
    if (r.ok) {
      this.flagsSet('trackedQuest', id);
      this.persist('safehouse', true);
    }
    return r.ok;
  }
  debugCompleteQuest(id: string): boolean {
    const q = this.content.sideQuests.find((x) => x.id === id);
    if (!q) return false;
    if (this.run.sideQuests?.[id]?.status !== 'active') {
      if (!this.debugAcceptQuest(id)) return false;
    }
    let guard = 0;
    while (guard < q.steps.length + 3) {
      guard += 1;
      const st = this.run.sideQuests?.[id];
      if (!st || st.status !== 'active') break;
      const step = q.steps[st.step];
      if (!step) break;
      let target = step.target;
      if (target.startsWith('talk:')) target = target.slice('talk:'.length);
      const type = step.kind === 'kill' ? 'kill' : step.kind === 'talk' ? 'talk' : 'interact';
      const res = this.triggerQuestEvent({ type: type as 'interact' | 'talk' | 'kill', target });
      if (res.advanced < 1) break;
    }
    this.persist('safehouse', true);
    this.pushHud();
    return this.run.sideQuests?.[id]?.status === 'done';
  }
  debugTriggerEvent(id: string): boolean {
    return this.triggerEventById(id);
  }
  debugKillPlayer(): void {
    this.godMode = false;
    this.player.invulnT = 0;
    this.player.iframesT = 0;
    this.player.hp = 1;
    this.damagePlayer(999, 'debug');
  }
  debugSetGodMode(on: boolean): void {
    this.setGodMode(on);
  }
  debugSetRadioIntel(level: number): void {
    // QA helper: grants an instant radio-intel level for map/T-Rex markers.
    this.flagsSet('debugRadio', level);
  }
  debugListInteractables(): Array<{ id: string; x: number; y: number; active: boolean }> {
    return this.interactables.map((it) => ({ id: it.id, x: it.x, y: it.y, active: this.promptForRuntime(it).active }));
  }
  debugGetDino(id: string): DinoRuntime | undefined {
    return this.dinos.find((d) => d.id === id);
  }
  /** QA helper: freeze a dino in place facing a fixed direction (rear/front weak-point tests). */
  freezeDino(id: string, facing: number, seconds = 12): boolean {
    const d = this.dinos.find((x) => x.id === id);
    if (!d || d.dead) return false;
    d.facing = facing;
    d.aggroT = 0;
    d.windupT = 0;
    d.path = [];
    d.lastSeenT = 0;
    d.state = 'stunned';
    d.stunUntil = Math.max(d.stunUntil, this.time + seconds);
    return true;
  }
  debugSetDinoAggro(id: string, on = true): boolean {
    const d = this.dinos.find((x) => x.id === id);
    if (!d || d.dead) return false;
    d.active = true;
    d.aggroT = on ? 8 : 0;
    d.lastSeenT = this.time;
    d.lastSeenX = this.player.x;
    d.lastSeenY = this.player.y;
    if (on) d.state = 'alert';
    return true;
  }
  debugEndChapter(): void {
    this.debugCompleteMain();
  }
}

/* ------------------------------ module helpers ----------------------------- */

function EconSafe<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}

function awaitKeepDino(d: DinoRuntime, _time: number): boolean {
  if (!d.transient) return true;
  if (!d.dead) return true;
  return d.corpseT < 26;
}

interface RawLine {
  key?: string;
  speaker: string;
  text: string;
  radio?: boolean;
  portraitId?: string;
}

export type { DinoRuntime, PlayerRuntime, RawLine, PickupRuntime };
