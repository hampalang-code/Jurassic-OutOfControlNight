/**
 * GameSession — the runtime for one chapter.
 *
 * Owns the Three.js renderer, player controller, dinosaur AI, combat and
 * stealth rules, interactables, checkpoints, save callbacks and scripted
 * chapter phases. Chapters drive set pieces through the public methods on
 * this class.
 */
import * as THREE from 'three';
import { gameInput } from './input';
import { ARCHIVE_TOTAL, CHARACTER_KITS, ENEMY_TUNING, PERSONAL_NODE_COUNT } from './characters';
import type { CharacterId, ChapterId, DinoSpecies, RadioLine, Rect, RunSave, Vec2 } from './types';
import { CHAPTERS, type ChapterDef, type PhaseDef } from './chapters';
import {
  FALLBACK_ACTOR_HEIGHTS,
  GameRenderer,
  makeGlyphSprite,
  makeGlyphTexture,
  SpriteView,
  type GlyphKind,
  type LoadedArt,
  type LoadedSprite,
} from './renderer';
import {
  clamp,
  dist,
  hasLineOfSight,
  NavGrid,
  normalize,
  pointInRect,
  resolveCircle,
  segmentIntersectsRect,
} from './nav';
import { ARCHIVES, CHARACTER_COPY, CHAPTER_COPY, PERSONAL_NODES, RADIO } from '../content';
import type { AudioEngine, MusicMood, SfxName } from '../audio';
import { speechVoiceKey, VOICE_CLIPS, VOICE_PRELOAD } from '../audio/voice-manifest';
import type { GameUI, HudState } from '../ui/contract';
import type { MapDef } from './world-types';

export type SessionMode = 'cutscene' | 'playing' | 'dead' | 'done';

/** Keep in sync with the UI dialogue typewriter (CHAR_MS in src/ui/dialogue.ts). */
const DIALOGUE_CHAR_MS = 26;

/** Resolve a radio/node line to its generated speech clip, if present. */
function voiceKeyForLine(line: RadioLine): string | null {
  const key = speechVoiceKey(line.speaker, line.text);
  return VOICE_CLIPS[key] ? key : null;
}

interface RadioQueueEntry {
  line: RadioLine;
  time: number;
  voiceKey: string | null;
}

export interface SessionCallbacks {
  onSave(run: RunSave): void;
  onChapterComplete(run: RunSave, chapter: ChapterId): void;
  onFatal?(error: unknown): void;
}

export interface SessionOptions {
  character: CharacterId;
  chapter: ChapterId;
  run: RunSave;
  startPhaseId?: string;
  ui: GameUI;
  audio: AudioEngine;
  art: LoadedArt;
  container: HTMLElement;
  callbacks: SessionCallbacks;
  /** Debug / QA: skip blocking intro dialogue and cinematic camera setup. */
  skipIntro?: boolean;
}

export type EnemyAi = 'stalker' | 'trex' | 'scripted' | 'ambient';
export type EnemyState =
  | 'patrol'
  | 'suspicious'
  | 'search'
  | 'chase'
  | 'windup'
  | 'recover'
  | 'trapped'
  | 'retreat'
  | 'lured'
  | 'fight'
  | 'scripted'
  | 'attack';

export interface EnemySpawnSpec {
  kind: DinoSpecies;
  x: number;
  y: number;
  ai?: EnemyAi;
  patrol?: Vec2[];
  aggro?: boolean;
  invulnerable?: boolean;
  name?: string;
  faceX?: number;
  alpha?: number;
  heightMul?: number;
  onRepelled?: () => void;
  onTrapped?: () => void;
  custom?: Record<string, unknown>;
}

export interface EnemyEntity {
  id: number;
  kind: DinoSpecies;
  name?: string;
  ai: EnemyAi;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  faceX: number;
  radius: number;
  height: number;
  hp: number;
  maxHp: number;
  invulnerable: boolean;
  alive: boolean;
  state: EnemyState;
  stateT: number;
  cooldown: number;
  aggro: boolean;
  alert: number;
  lastKnown: Vec2 | null;
  lostSightT: number;
  patrol: Vec2[];
  patrolIdx: number;
  patrolWait: number;
  home: Vec2;
  path: Vec2[];
  pathIdx: number;
  pathTimer: number;
  stuckT: number;
  trappedUntil: number;
  hitFlash: number;
  luredUntil: number;
  retreatT: number;
  fightTimer: number;
  actionTimer: number;
  baseAlpha: number;
  onRepelled?: () => void;
  onTrapped?: () => void;
  custom: Record<string, unknown>;
  view: SpriteView;
  shadow: SpriteView;
  glyph: THREE.Sprite;
  glyphKind: GlyphKind | null;
  barBg: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  barFill: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
}

export interface NpcEntity {
  kind: 'tim' | 'lex' | 'guard';
  x: number;
  y: number;
  faceX: number;
  height: number;
  view: SpriteView;
  shadow: SpriteView;
}

export interface InteractableSpec {
  id: string;
  x: number;
  y: number;
  prompt: string;
  disabledPrompt?: string;
  radius?: number;
  kind?: 'archive' | 'node' | 'main' | 'lore';
  persistent?: boolean;
  marker?: GlyphKind | null;
  markerSize?: number;
  enabled?: () => boolean;
  onInteract: () => void;
  onDisabled?: () => void;
}

interface Interactable extends InteractableSpec {
  enabledFn: () => boolean;
  markerSprite: THREE.Sprite | null;
  bobPhase: number;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  owner: 'player' | 'enemy';
  damage: number;
  stagger: number;
  poison: boolean;
  radius: number;
  sprite: THREE.Sprite;
}

interface TrapEntity {
  x: number;
  y: number;
  sprite: THREE.Sprite;
  glow: THREE.Sprite;
}

interface DecoyEntity {
  x: number;
  y: number;
  until: number;
  radius: number;
  glow: THREE.Sprite;
  core: THREE.Sprite;
  ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
}

interface MedkitEntity {
  x: number;
  y: number;
  sprite: THREE.Sprite;
}

interface SparkParticle {
  sprite: THREE.Sprite;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface RingFx {
  mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  t: number;
  dur: number;
  from: number;
  to: number;
}

interface ArcFx {
  mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  t: number;
  dur: number;
}

interface PlayerState {
  x: number;
  y: number;
  facing: 1 | -1;
  aimAngle: number;
  hp: number;
  maxHp: number;
  attackCooldown: number;
  attackAnim: number;
  dodgeCooldown: number;
  dodgeTime: number;
  dodgeDirX: number;
  dodgeDirY: number;
  iframes: number;
  skillCooldown: number;
  hurtFlash: number;
  hidden: boolean;
  poisonTime: number;
  poisonTick: number;
  scanUntil: number;
  moving: boolean;
  noiseTimer: number;
  stepTimer: number;
  dead: boolean;
  godMode: boolean;
  speedMul: number;
}

const DEFAULT_ENEMY = {
  maxHp: 60,
  speed: 100,
  chaseSpeed: 120,
  sightRange: 260,
  sightHalfAngle: 0.8,
  hearingRange: 160,
  attackRange: 80,
  attackDamage: 12,
  windup: 0.5,
  recover: 0.7,
  cooldown: 1.2,
  height: 120,
};

const ENEMY_RADIUS: Record<DinoSpecies, number> = {
  trex: 78,
  raptor: 24,
  dilophosaurus: 27,
  gallimimus: 24,
  brachiosaurus: 72,
  triceratops: 54,
};

export class GameSession {
  readonly character: CharacterId;
  readonly chapterId: ChapterId;
  readonly run: RunSave;
  readonly ui: GameUI;
  readonly audio: AudioEngine;
  readonly art: LoadedArt;
  readonly chapterDef: ChapterDef;
  readonly map: MapDef;
  readonly renderer: GameRenderer;
  readonly flags: Record<string, boolean | number | string | null> = {};

  player!: PlayerState;
  enemies: EnemyEntity[] = [];
  npcs: NpcEntity[] = [];
  mode: SessionMode = 'cutscene';
  paused = false;
  phaseIndex = 0;
  justRespawned = false;
  /** True while the initial resume from a save is being set up. */
  private resumed = false;
  private firstEntry = true;

  private readonly container: HTMLElement;
  private readonly callbacks: SessionCallbacks;
  private readonly startPhaseId?: string;
  private readonly forceSkipIntro: boolean;
  private readonly nav: NavGrid;
  private readonly bounds: { width: number; height: number; margin: number };

  private interactables: Interactable[] = [];
  private nearInteractable: Interactable | null = null;
  private projectiles: Projectile[] = [];
  private traps: TrapEntity[] = [];
  private decoys: DecoyEntity[] = [];
  private medkits: MedkitEntity[] = [];
  private sparks: SparkParticle[] = [];
  private rings: RingFx[] = [];
  private arcs: ArcFx[] = [];
  private scanTrail: THREE.Sprite[] = [];
  private scanAuras: THREE.Sprite[] = [];
  private waypointMarker: THREE.Sprite | null = null;

  private phaseElapsed = 0;
  private time = 0;
  private deathTimer = 0;
  private radioQueue: RadioQueueEntry[] = [];
  private radioLine: RadioLine | null = null;
  private busy = false;
  private transitioning = false;
  private pendingPhase: number | null = null;
  private pendingFinish: { outroKey?: string; skipOutro?: boolean } | null = null;
  private finishing = false;
  private disposed = false;
  private raf = 0;
  private lastTs = 0;
  private hudTimer = 0;
  private danger = 0;
  private lightningTimer = 8 + Math.random() * 6;
  private sectionTime = 0;
  private walkSfxTimer = 0;
  private heartbeatTimer = 0;
  private readonly playerStart = { x: 0, y: 0 };

  private camOverride: { x: number; y: number; until: number } | null = null;
  private hasCustomZoom = false;

  private playerView!: SpriteView;
  private playerShadow!: SpriteView;
  private playerFrames!: { idle: LoadedSprite; move?: LoadedSprite; attack?: LoadedSprite; hurt?: LoadedSprite };

  private debugGod = false;

  constructor(opts: SessionOptions) {
    this.character = opts.character;
    this.chapterId = opts.chapter;
    this.run = opts.run;
    this.ui = opts.ui;
    this.audio = opts.audio;
    this.art = opts.art;
    this.container = opts.container;
    this.callbacks = opts.callbacks;
    this.startPhaseId = opts.startPhaseId;
    this.forceSkipIntro = Boolean(opts.skipIntro);
    this.chapterDef = CHAPTERS[opts.chapter];
    this.map = this.chapterDef.map;
    this.bounds = { width: this.map.width, height: this.map.height, margin: 34 };
    this.nav = new NavGrid(this.map.width, this.map.height, this.map.obstacles, 46, 24);
    this.renderer = new GameRenderer(this.container, this.art);
  }

  /* ------------------------------------------------------------------ */
  /* Lifecycle                                                           */
  /* ------------------------------------------------------------------ */

  async start(): Promise<void> {
    try {
      if (this.audio.getVoiceEnabled()) {
        const preload = VOICE_PRELOAD.chapters[String(this.chapterId) as '1' | '2' | '3'] ?? [];
        if (preload.length) void this.audio.preloadVoice(preload);
      }
      this.renderer.buildMap(this.map);
      this.setupPlayer();
      this.setupPersistentInteractables();
      this.spawnMedkits();
      this.applyAtmosphere();

      const startIndex = this.resolveStartPhase();
      this.ui.showGame(this.buildHud());
      this.startLoop();
      await this.enterPhase(startIndex, { respawn: false });
    } catch (err) {
      console.error('[GameSession] start failed', err);
      this.callbacks.onFatal?.(err);
      throw err;
    }
  }

  private resolveStartPhase(): number {
    if (this.startPhaseId) {
      const idx = this.chapterDef.phases.findIndex((p) => p.id === this.startPhaseId);
      if (idx >= 0) {
        this.resumed = true;
        return idx;
      }
    }
    return 0;
  }

  private setupPlayer(): void {
    const kit = CHARACTER_KITS[this.character];
    const phase = this.chapterDef.phases[0];
    this.playerStart.x = phase.respawn.x;
    this.playerStart.y = phase.respawn.y;
    this.player = {
      x: phase.respawn.x,
      y: phase.respawn.y,
      facing: 1,
      aimAngle: 0,
      hp: kit.maxHp,
      maxHp: kit.maxHp,
      attackCooldown: 0,
      attackAnim: 0,
      dodgeCooldown: 0,
      dodgeTime: 0,
      dodgeDirX: 0,
      dodgeDirY: 0,
      iframes: 0,
      skillCooldown: 0,
      hurtFlash: 0,
      hidden: false,
      poisonTime: 0,
      poisonTick: 0,
      scanUntil: 0,
      moving: false,
      noiseTimer: 0,
      stepTimer: 0,
      dead: false,
      godMode: false,
      speedMul: 1,
    };
    this.playerFrames = this.art.characters[this.character];
    const height = this.art.actorHeights[this.character] ?? FALLBACK_ACTOR_HEIGHTS[this.character];
    this.playerView = new SpriteView(this.playerFrames.idle, { height, alpha: 1, z: 8 });
    this.playerShadow = new SpriteView(this.art.fx.shadow, {
      height: Math.max(28, height * 0.28),
      alpha: 0.62,
      z: 2,
      renderOrder: 45,
      ax: 0.5,
      ay: 0.5,
    });
    this.renderer.addToScene(this.playerShadow.mesh);
    this.renderer.addToScene(this.playerView.mesh);
    this.playerView.setPosition(this.player.x, this.player.y);
    this.playerShadow.setPosition(this.player.x, this.player.y - 4);
  }

  private setupPersistentInteractables(): void {
    // Archives.
    for (const placement of this.chapterDef.archives) {
      if (this.run.archives.includes(placement.id)) continue;
      const archive = ARCHIVES.find((a) => a.id === placement.id);
      const title = archive?.title ?? '园区档案';
      this.addInteractable({
        id: `archive-${placement.id}`,
        x: placement.x,
        y: placement.y,
        prompt: `拾取园区档案 · ${title}`,
        radius: 86,
        kind: 'archive',
        persistent: true,
        marker: 'archive',
        markerSize: 34,
        onInteract: () => this.collectArchive(placement.id),
      });
    }
    // Selected character's chapter node (interact type).
    const idx = this.chapterId - 1;
    const setup = this.chapterDef.personalNodes[this.character];
    if (setup && setup.kind === 'interact' && setup.x !== undefined && setup.y !== undefined && !this.run.personalNodes[idx]) {
      this.addInteractable({
        id: `node-${this.character}`,
        x: setup.x,
        y: setup.y,
        prompt: setup.prompt ?? '完成专属目标',
        radius: setup.radius ?? 92,
        kind: 'node',
        persistent: true,
        marker: 'node',
        markerSize: 38,
        onInteract: () => {
          this.completePersonalNode(idx);
        },
      });
    }
  }

  private spawnMedkits(): void {
    const kit = CHARACTER_KITS[this.character];
    for (const pos of this.chapterDef.medkits ?? []) {
      const sprite = makeGlyphSprite('medkit', 34);
      sprite.renderOrder = 2450;
      sprite.position.set(pos.x, pos.y + 8, 9);
      this.renderer.addToScene(sprite);
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.art.fx.glow.texture,
          color: 0xffcf7a,
          transparent: true,
          opacity: 0.28,
          depthTest: false,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        }),
      );
      glow.scale.set(90, 90, 1);
      glow.position.set(pos.x, pos.y + 4, 7);
      glow.renderOrder = 2440;
      glow.userData.baseOpacity = 0.28;
      glow.userData.follow = sprite;
      this.medkits.push({ x: pos.x, y: pos.y, sprite });
      this.renderer.addToScene(glow);
      sprite.userData.glow = glow;
      void kit;
    }
  }

  private applyAtmosphere(): void {
    this.audio.setRain(this.map.rain ?? (this.map.interior ? 0.08 : 0.7));
    this.audio.setMusic(this.chapterDef.baseMusic);
  }

  private startLoop(): void {
    this.lastTs = performance.now();
    const tick = (now: number) => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0, (now - this.lastTs) / 1000));
      this.lastTs = now;
      try {
        this.update(dt);
      } catch (err) {
        console.error('[GameSession] update error', err);
        this.callbacks.onFatal?.(err);
      }
      this.renderer.update(dt);
      this.renderer.render(dt);
    };
    this.raf = requestAnimationFrame(tick);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    gameInput.setEnabled(false);
    gameInput.reset();
    this.audio.stopVoice();
    this.clearTransient();
    this.removeAllPersistentMarkers();
    this.removeWaypointMarker();
    if (this.playerView) {
      this.renderer.removeFromScene(this.playerView.mesh);
      this.playerView.dispose();
    }
    if (this.playerShadow) {
      this.renderer.removeFromScene(this.playerShadow.mesh);
      this.playerShadow.dispose();
    }
    this.audio.setRain(0);
    this.renderer.dispose();
  }

  /* ------------------------------------------------------------------ */
  /* Public helpers for chapters                                         */
  /* ------------------------------------------------------------------ */

  get shouldPlayIntro(): boolean {
    if (this.forceSkipIntro) return false;
    return !this.justRespawned && !(this.firstEntry && this.resumed);
  }

  get currentPhase(): PhaseDef {
    return this.chapterDef.phases[this.phaseIndex];
  }

  get currentPhaseId(): string {
    return this.currentPhase?.id ?? 'start';
  }

  get elapsed(): number {
    return this.phaseElapsed;
  }

  get sessionTime(): number {
    return this.time;
  }

  isPlaying(): boolean {
    return this.mode === 'playing' && !this.paused && !this.busy;
  }

  setMusic(mood: MusicMood): void {
    this.audio.setMusic(mood);
  }

  setRain(intensity: number): void {
    this.audio.setRain(intensity);
    this.renderer.setRain(intensity);
  }

  playSfx(name: SfxName, opts?: { volume?: number; rate?: number }): void {
    this.audio.playSfx(name, opts);
  }

  toast(text: string, kind: 'info' | 'success' | 'danger' = 'info'): void {
    this.ui.showToast(text, kind);
  }

  shakeCamera(amount: number, duration: number): void {
    this.renderer.shake(amount, duration);
  }

  flashScreen(color: number, opacity: number, duration = 0.22): void {
    this.renderer.flashScreen(color, opacity, duration);
  }

  setCameraFocus(x: number, y: number, durationSec = 2.5, zoom?: number): void {
    this.camOverride = { x, y, until: durationSec <= 0 ? Number.POSITIVE_INFINITY : this.time + durationSec };
    if (zoom !== undefined) {
      this.hasCustomZoom = true;
      this.renderer.setZoom(zoom);
    }
  }

  clearCameraFocus(): void {
    this.camOverride = null;
    if (this.hasCustomZoom) {
      this.hasCustomZoom = false;
      this.renderer.setZoom(600);
    }
  }

  snapCameraToPlayer(): void {
    this.renderer.snapCamera(this.player.x, this.player.y);
  }

  setObjective(objective: string, detail?: string, target?: Vec2 | null): void {
    this.objective = objective;
    this.objectiveDetail = detail;
    if (target !== undefined) this.setWaypoint(target);
    this.updateHudNow();
  }

  setWaypoint(target: Vec2 | null): void {
    this.waypoint = target ? { x: target.x, y: target.y } : null;
    this.removeWaypointMarker();
    if (target) {
      const marker = makeGlyphSprite('objective', 40);
      marker.position.set(target.x, target.y + 26, 9);
      marker.renderOrder = 2550;
      this.waypointMarker = marker;
      this.renderer.addToScene(marker);
    }
  }

  private removeWaypointMarker(): void {
    if (this.waypointMarker) {
      this.renderer.removeFromScene(this.waypointMarker);
      (this.waypointMarker.material as THREE.SpriteMaterial).dispose();
      this.waypointMarker = null;
    }
  }

  /** Build a HUD-radio queue entry; voice clips extend the subtitle duration. */
  private makeRadioEntry(line: RadioLine, perLineSec?: number): RadioQueueEntry {
    const voiceKey = voiceKeyForLine(line);
    const fallback = perLineSec ?? Math.max(2.6, 2.0 + line.text.length * 0.075);
    let time = fallback;
    if (voiceKey && this.audio.getVoiceEnabled()) {
      const clip = VOICE_CLIPS[voiceKey];
      if (clip) time = Math.max(fallback, clip.durationMs / 1000 + 0.4);
    }
    return { line, time, voiceKey };
  }

  /** Start the voice clip of a HUD-radio line (or stop if it has none). */
  private playRadioEntryVoice(entry: RadioQueueEntry | undefined): void {
    if (entry?.voiceKey && this.audio.getVoiceEnabled()) this.audio.playVoice(entry.voiceKey);
    else this.audio.stopVoice();
  }

  setRadio(keyOrLines: string | RadioLine[], perLineSec?: number): void {
    const lines = typeof keyOrLines === 'string' ? RADIO[keyOrLines] ?? [] : keyOrLines;
    this.audio.stopVoice();
    this.radioQueue = lines.map((line) => this.makeRadioEntry(line, perLineSec));
    this.radioLine = this.radioQueue[0]?.line ?? null;
    if (this.radioLine) {
      this.audio.playSfx('radio', { volume: 0.55 });
      this.playRadioEntryVoice(this.radioQueue[0]);
    }
    this.updateHudNow();
  }

  queueRadio(keyOrLines: string | RadioLine[], perLineSec?: number): void {
    const lines = typeof keyOrLines === 'string' ? RADIO[keyOrLines] ?? [] : keyOrLines;
    if (!lines.length) return;
    const wasEmpty = this.radioQueue.length === 0;
    for (const line of lines) {
      this.radioQueue.push(this.makeRadioEntry(line, perLineSec));
    }
    if (wasEmpty) {
      this.radioLine = this.radioQueue[0].line;
      this.audio.playSfx('radio', { volume: 0.55 });
      this.playRadioEntryVoice(this.radioQueue[0]);
      this.updateHudNow();
    }
  }

  clearRadio(): void {
    this.radioQueue = [];
    this.radioLine = null;
    this.audio.stopVoice();
    this.updateHudNow();
  }

  async talk(
    keyOrLines: string | RadioLine[],
    opts: { variant?: 'radio' | 'cutscene'; allowSkip?: boolean } = {},
  ): Promise<void> {
    if (this.disposed) return;
    const lines = typeof keyOrLines === 'string' ? RADIO[keyOrLines] ?? [] : keyOrLines;
    if (!lines.length) return;
    const wasPlaying = this.mode === 'playing';
    if (wasPlaying) {
      this.mode = 'cutscene';
      this.syncInput();
    }
    this.cancelRadio();
    this.audio.playSfx('radio', { volume: 0.6 });

    // Voice-over: preload the lines' clips, then let the dialogue overlay drive
    // per-line playback + auto-advance. When voice is disabled or a clip is
    // missing, the dialogue keeps its original manual text pacing.
    const voiceOn = this.audio.getVoiceEnabled();
    const voiceKeys = lines.map((line) => voiceKeyForLine(line));
    if (voiceOn) {
      const preload = voiceKeys.filter((k): k is string => Boolean(k));
      if (preload.length) await this.audio.preloadVoice(preload);
    }
    const lineAutoAdvanceMs = lines.map((line, i) => {
      if (!voiceOn) return 0;
      const key = voiceKeys[i];
      const clip = key ? VOICE_CLIPS[key] : undefined;
      if (!clip) return 0;
      // UI reveals the text at DIALOGUE_CHAR_MS per character; wait until the
      // voice has finished + 0.6s after that reveal completes.
      return Math.max(300, Math.round(clip.durationMs + 600 - line.text.length * DIALOGUE_CHAR_MS));
    });
    const hasAuto = lineAutoAdvanceMs.some((ms) => ms > 0);
    try {
      await this.ui.showDialogue({
        lines,
        variant: opts.variant ?? 'cutscene',
        allowSkip: opts.allowSkip ?? true,
        ...(hasAuto ? { lineAutoAdvanceMs } : {}),
        onLineShow: (_index, line) => {
          const key = voiceKeyForLine(line);
          if (key && this.audio.getVoiceEnabled()) this.audio.playVoice(key);
          else this.audio.stopVoice();
        },
      });
    } catch (err) {
      console.warn('[GameSession] dialogue failed', err);
    } finally {
      this.audio.stopVoice();
    }
    if (this.disposed) return;
    if (wasPlaying && this.mode === 'cutscene' && !this.busy && !this.finishing && !this.pendingFinish) {
      this.mode = 'playing';
      this.syncInput();
      this.updateHudNow();
    }
  }

  addInteractable(spec: InteractableSpec): string {
    const markerSize = spec.markerSize ?? 36;
    let markerSprite: THREE.Sprite | null = null;
    if (spec.marker !== null) {
      const kind = spec.marker ?? (spec.kind === 'archive' ? 'archive' : spec.kind === 'node' ? 'node' : 'interact');
      markerSprite = makeGlyphSprite(kind, markerSize);
      markerSprite.position.set(spec.x, spec.y + 24, 9);
      markerSprite.renderOrder = 2620;
      this.renderer.addToScene(markerSprite);
    }
    const item: Interactable = {
      ...spec,
      enabledFn: spec.enabled ?? (() => true),
      markerSprite,
      bobPhase: Math.random() * Math.PI * 2,
    };
    this.interactables.push(item);
    return spec.id;
  }

  updateInteractable(id: string, patch: Partial<Pick<InteractableSpec, 'prompt' | 'disabledPrompt' | 'enabled' | 'onInteract' | 'onDisabled'>>): void {
    const item = this.interactables.find((i) => i.id === id);
    if (!item) return;
    if (patch.prompt !== undefined) item.prompt = patch.prompt;
    if (patch.disabledPrompt !== undefined) item.disabledPrompt = patch.disabledPrompt;
    if (patch.enabled !== undefined) item.enabledFn = patch.enabled;
    if (patch.onInteract !== undefined) item.onInteract = patch.onInteract;
    if (patch.onDisabled !== undefined) item.onDisabled = patch.onDisabled;
  }

  removeInteractable(id: string): void {
    const idx = this.interactables.findIndex((i) => i.id === id);
    if (idx < 0) return;
    const [item] = this.interactables.splice(idx, 1);
    this.disposeInteractable(item);
    if (this.nearInteractable === item) this.nearInteractable = null;
  }

  private disposeInteractable(item: Interactable): void {
    if (item.markerSprite) {
      this.renderer.removeFromScene(item.markerSprite);
      (item.markerSprite.material as THREE.SpriteMaterial).dispose();
      item.markerSprite = null;
    }
  }

  private removeAllPersistentMarkers(): void {
    for (const item of this.interactables) this.disposeInteractable(item);
    this.interactables = [];
    this.nearInteractable = null;
  }

  spawnEnemy(spec: EnemySpawnSpec): EnemyEntity {
    const kind = spec.kind;
    const fallback = DEFAULT_ENEMY;
    const tuning =
      kind === 'raptor' || kind === 'dilophosaurus' || kind === 'trex' || kind === 'gallimimus'
        ? ENEMY_TUNING[kind]
        : fallback;
    const ai: EnemyAi = spec.ai ?? (kind === 'raptor' || kind === 'dilophosaurus' ? 'stalker' : kind === 'trex' ? 'trex' : 'scripted');
    const frames = this.art.dinos[kind];
    const baseHeight = this.art.actorHeights[kind] ?? tuning.height ?? FALLBACK_ACTOR_HEIGHTS[kind] ?? 140;
    const height = baseHeight * (spec.heightMul ?? 1);
    const view = new SpriteView(frames.idle, { height, alpha: spec.alpha ?? 1, z: 9 });
    const shadow = new SpriteView(this.art.fx.shadow, {
      height: Math.max(26, height * (kind === 'trex' ? 0.22 : 0.25)),
      alpha: 0.58,
      z: 2,
      renderOrder: 45,
      ax: 0.5,
      ay: 0.5,
    });
    shadow.setPosition(spec.x, spec.y - 4);
    this.renderer.addToScene(shadow.mesh);
    this.renderer.addToScene(view.mesh);
    const glyph = makeGlyphSprite('alert', kind === 'trex' ? 46 : 38);
    glyph.visible = false;
    this.renderer.addToScene(glyph);
    const barBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: 0x0a1512, transparent: true, opacity: 0.78, depthTest: false, depthWrite: false, toneMapped: false }),
    );
    barBg.renderOrder = 2640;
    barBg.visible = false;
    const barFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: 0xf2b33d, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, toneMapped: false }),
    );
    barFill.renderOrder = 2641;
    barFill.visible = false;
    this.renderer.addToScene(barBg);
    this.renderer.addToScene(barFill);

    const entity: EnemyEntity = {
      id: this.nextEnemyId++,
      kind,
      name: spec.name,
      ai,
      x: spec.x,
      y: spec.y,
      prevX: spec.x,
      prevY: spec.y,
      faceX: spec.faceX ?? 1,
      radius: ENEMY_RADIUS[kind],
      height,
      hp: tuning.maxHp,
      maxHp: tuning.maxHp,
      invulnerable: Boolean(spec.invulnerable || kind === 'trex'),
      alive: true,
      state: spec.aggro ? (ai === 'stalker' || ai === 'trex' ? 'chase' : 'scripted') : ai === 'scripted' || ai === 'ambient' ? 'scripted' : 'patrol',
      stateT: 0,
      cooldown: 0.4 + Math.random() * 0.5,
      aggro: Boolean(spec.aggro),
      alert: 0,
      lastKnown: spec.aggro ? { x: this.player.x, y: this.player.y } : null,
      lostSightT: 0,
      patrol: spec.patrol ? spec.patrol.map((p) => ({ ...p })) : [],
      patrolIdx: 0,
      patrolWait: 0.4 + Math.random() * 0.8,
      home: { x: spec.x, y: spec.y },
      path: [],
      pathIdx: 0,
      pathTimer: 0,
      stuckT: 0,
      trappedUntil: 0,
      hitFlash: 0,
      luredUntil: 0,
      retreatT: 0,
      fightTimer: 0,
      actionTimer: 0,
      baseAlpha: spec.alpha ?? 1,
      onRepelled: spec.onRepelled,
      onTrapped: spec.onTrapped,
      custom: spec.custom ?? {},
      view,
      shadow,
      glyph,
      glyphKind: null,
      barBg,
      barFill,
    };
    this.enemies.push(entity);
    this.finalizeEnemyVisual(entity, 0, true);
    return entity;
  }

  private nextEnemyId = 1;

  spawnNpc(kind: 'tim' | 'lex' | 'guard', x: number, y: number, faceX = 1): NpcEntity {
    const loaded = this.art.npcs[kind];
    const height = this.art.actorHeights[kind] ?? (kind === 'guard' ? 118 : 84);
    const view = new SpriteView(loaded, { height, alpha: 1, z: 8 });
    const shadow = new SpriteView(this.art.fx.shadow, {
      height: height * 0.3,
      alpha: 0.5,
      z: 2,
      renderOrder: 45,
      ax: 0.5,
      ay: 0.5,
    });
    shadow.setPosition(x, y - 3);
    this.renderer.addToScene(shadow.mesh);
    this.renderer.addToScene(view.mesh);
    view.setPosition(x, y);
    view.setFlip(faceX < 0);
    view.setRenderOrder(this.renderer.depthForY(y, 8));
    const npc: NpcEntity = { kind, x, y, faceX, height, view, shadow };
    this.npcs.push(npc);
    return npc;
  }

  removeNpc(npc: NpcEntity): void {
    const idx = this.npcs.indexOf(npc);
    if (idx >= 0) this.npcs.splice(idx, 1);
    this.renderer.removeFromScene(npc.view.mesh);
    this.renderer.removeFromScene(npc.shadow.mesh);
    npc.view.dispose();
    npc.shadow.dispose();
  }

  removeEnemy(enemy: EnemyEntity): void {
    const idx = this.enemies.indexOf(enemy);
    if (idx >= 0) this.enemies.splice(idx, 1);
    this.renderer.removeFromScene(enemy.view.mesh);
    this.renderer.removeFromScene(enemy.shadow.mesh);
    this.renderer.removeFromScene(enemy.glyph);
    this.renderer.removeFromScene(enemy.barBg);
    this.renderer.removeFromScene(enemy.barFill);
    enemy.view.dispose();
    enemy.shadow.dispose();
    enemy.barBg.geometry.dispose();
    enemy.barBg.material.dispose();
    enemy.barFill.geometry.dispose();
    enemy.barFill.material.dispose();
    (enemy.glyph.material as THREE.SpriteMaterial).dispose();
  }

  advancePhase(): void {
    if (this.finishing || this.pendingPhase !== null) return;
    const next = this.phaseIndex + 1;
    this.pendingPhase = next;
    this.mode = 'cutscene';
    this.syncInput();
  }

  finishChapter(outroKey?: string): void {
    if (this.finishing || this.pendingFinish) return;
    this.pendingFinish = { outroKey };
    this.mode = 'cutscene';
    this.syncInput();
  }

  completePersonalNode(index: number): boolean {
    if (index < 0 || index >= PERSONAL_NODE_COUNT) return false;
    if (this.run.personalNodes[index]) return true;
    this.run.personalNodes[index] = true;
    const copy = PERSONAL_NODES[this.character]?.[index];
    this.removeInteractable(`node-${this.character}`);
    this.healPlayer(12, true);
    this.audio.playSfx('personal_done');
    this.spawnRing(this.player.x, this.player.y, 0xffd166, 120, 0.7);
    this.ui.showToast(`专属节点完成 · ${copy?.title ?? '个人目标'}`, 'success');
    if (copy?.completeText) {
      // Milestone feedback should not sit behind ambient radio chatter: play it now.
      this.clearRadio();
      this.queueRadio([{ speaker: CHARACTER_COPY[this.character].name, text: copy.completeText }], 4.4);
    }
    try {
      this.chapterDef.onPersonalNode?.(this, index);
    } catch (err) {
      console.warn('[GameSession] onPersonalNode handler failed', err);
    }
    this.saveProgress();
    this.updateHudNow();
    return true;
  }

  private collectArchive(id: string): void {
    if (this.run.archives.includes(id)) return;
    this.run.archives.push(id);
    this.removeInteractable(`archive-${id}`);
    const archive = ARCHIVES.find((a) => a.id === id);
    this.audio.playSfx('archive');
    this.ui.showToast(`园区档案 +1 · ${archive?.title ?? id}（${this.run.archives.length}/${ARCHIVE_TOTAL}）`, 'success');
    this.saveProgress();
    this.updateHudNow();
  }

  healPlayer(amount: number, silent = false): void {
    const before = this.player.hp;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + amount);
    if (!silent && this.player.hp > before) {
      this.ui.showToast(`生命 +${Math.round(this.player.hp - before)}`, 'success');
    }
  }

  damagePlayer(amount: number, opts: { poison?: boolean; ignoreIframes?: boolean; source?: string } = {}): void {
    if (this.disposed || this.mode !== 'playing' || this.player.dead) return;
    if (this.player.godMode || this.debugGod) return;
    if (!opts.ignoreIframes && this.player.iframes > 0) return;
    if (amount <= 0) return;
    this.player.hp = Math.max(0, this.player.hp - amount);
    this.player.hurtFlash = 0.22;
    if (!opts.ignoreIframes) this.player.iframes = 0.55;
    this.renderer.flashScreen(0xe24a32, 0.34, 0.24);
    this.renderer.shake(7 + Math.min(10, amount * 0.2), 0.26);
    this.audio.playSfx('hurt');
    if (opts.poison) {
      this.player.poisonTime = Math.max(this.player.poisonTime, 4);
      if (this.player.poisonTick <= 0) this.player.poisonTick = 1;
      this.ui.showToast('中毒：持续掉血，可用萨特勒的急救处置或医疗包缓解', 'danger');
    }
    if (this.player.hp <= 0) this.handleDeath();
    this.updateHudNow();
  }

  private handleDeath(): void {
    if (this.mode === 'dead' || this.mode === 'done') return;
    const kit = CHARACTER_KITS[this.character];
    void kit;
    this.player.dead = true;
    this.player.hp = 0;
    this.mode = 'dead';
    this.deathTimer = 1.55;
    this.run.deaths += 1;
    // Q5-A: death silences the current radio/voice immediately and clears the
    // queue so no follow-up line starts during the death fade.
    this.cancelRadio();
    this.syncInput();
    this.audio.playSfx('fail');
    this.renderer.flashScreen(0x000000, 0.82, 0.85);
    this.renderer.shake(16, 0.5);
    this.ui.showToast('你被击倒了……将从最近的检查点重来', 'danger');
    this.saveProgress();
    this.updateHudNow();
  }

  getPauseData() {
    const idx = this.chapterId - 1;
    return {
      character: this.character,
      chapter: this.chapterId,
      archives: [...this.run.archives],
      personalNodes: [...this.run.personalNodes] as boolean[],
      personalTitles: PERSONAL_NODES[this.character].map((n) => n.title),
      idx,
    };
  }

  setPaused(paused: boolean): void {
    if (this.disposed) return;
    if (paused && this.mode !== 'playing') return;
    this.paused = paused;
    if (paused) {
      // Q5-A: pause immediately silences the current radio/narration voice.
      this.audio.stopVoice();
    } else {
      // Resume: restart the current HUD-radio line's voice and give it enough
      // remaining time to finish cleanly (rather than leaving a silent tail).
      // If voice was toggled on while paused, also extend the queued lines so
      // their voices are not cut by the fallback text durations.
      if (this.audio.getVoiceEnabled()) {
        for (const entry of this.radioQueue) {
          if (!entry.voiceKey) continue;
          const clip = VOICE_CLIPS[entry.voiceKey];
          if (clip) entry.time = Math.max(entry.time, clip.durationMs / 1000 + 0.4);
        }
      }
      const current = this.radioQueue[0];
      if (current?.voiceKey && this.audio.getVoiceEnabled()) {
        const clip = VOICE_CLIPS[current.voiceKey];
        if (clip) {
          current.time = Math.max(current.time, clip.durationMs / 1000 + 0.4);
          this.audio.playVoice(current.voiceKey);
        }
      }
    }
    this.syncInput();
  }

  /* ------------------------------------------------------------------ */
  /* Objective / waypoint state                                          */
  /* ------------------------------------------------------------------ */

  private objective = '';
  private objectiveDetail: string | undefined;
  private waypoint: Vec2 | null = null;

  /* ------------------------------------------------------------------ */
  /* Phase flow                                                          */
  /* ------------------------------------------------------------------ */

  private async enterPhase(index: number, opts: { respawn: boolean }): Promise<void> {
    if (this.disposed || this.transitioning) return;
    this.transitioning = true;
    this.busy = true;
    this.pendingPhase = null;
    this.phaseIndex = Math.max(0, Math.min(this.chapterDef.phases.length - 1, index));
    const phase = this.chapterDef.phases[this.phaseIndex];
    this.justRespawned = opts.respawn;
    this.phaseElapsed = 0;
    this.mode = 'cutscene';
    this.syncInput();
    this.clearTransient();
    this.cancelRadio();
    this.clearCameraFocus();
    this.camOverride = null;

    const idx = this.chapterId - 1;
    this.objective = phase.objective;
    this.objectiveDetail = phase.objectiveDetail;
    this.setWaypoint(phase.target ?? null);

    // Reset player state at the checkpoint.
    this.player.x = phase.respawn.x;
    this.player.y = phase.respawn.y;
    this.player.hp = this.player.maxHp;
    this.player.dead = false;
    this.player.poisonTime = 0;
    this.player.poisonTick = 0;
    this.player.iframes = 0.6;
    this.player.attackCooldown = 0;
    this.player.attackAnim = 0;
    this.player.dodgeCooldown = 0;
    this.player.dodgeTime = 0;
    this.player.skillCooldown = 0;
    this.player.hurtFlash = 0;
    this.player.scanUntil = 0;
    this.player.hidden = false;
    this.player.facing = 1;
    this.danger = 0;
    this.removeScanTrail();
    this.playerView.setAlpha(1);
    this.playerView.setColor(0xffffff);
    this.playerView.setPosition(this.player.x, this.player.y);
    this.playerShadow.setPosition(this.player.x, this.player.y - 4);
    this.renderer.snapCamera(this.player.x, this.player.y);

    this.audio.setMusic(phase.music ?? this.chapterDef.baseMusic);
    this.renderer.setRain(phase.rain ?? this.map.rain ?? (this.map.interior ? 0.08 : 0.7));
    this.audio.setRain(phase.rain ?? this.map.rain ?? (this.map.interior ? 0.08 : 0.7));
    this.sectionTime = 0;

    this.updateHudNow();

    try {
      await phase.enter(this);
      if (this.disposed) return;
      // If enter() requested a phase change or finish, process through the loop.
      this.busy = false;
      this.transitioning = false;
      if (this.pendingPhase !== null || this.pendingFinish) {
        this.mode = 'cutscene';
        this.syncInput();
        return;
      }
      this.firstEntry = false;
      this.mode = 'playing';
      this.syncInput();
      this.run.chapter = this.chapterId;
      this.run.checkpointId = phase.id;
      this.run.checkpointLabel = phase.label;
      this.playerStart.x = phase.respawn.x;
      this.playerStart.y = phase.respawn.y;
      this.saveProgress();
      this.updateHudNow();
    } catch (err) {
      this.busy = false;
      this.transitioning = false;
      console.error('[GameSession] phase enter failed', err);
      this.callbacks.onFatal?.(err);
    }
    void idx;
  }

  private saveProgress(): void {
    this.run.chapter = this.chapterId;
    this.run.archives = [...new Set(this.run.archives)];
    this.run.personalNodes = [...this.run.personalNodes] as [boolean, boolean, boolean];
    const snapshot: RunSave = {
      ...this.run,
      archives: [...this.run.archives],
      personalNodes: [...this.run.personalNodes] as [boolean, boolean, boolean],
      updatedAt: Date.now(),
    };
    try {
      this.callbacks.onSave(snapshot);
    } catch (err) {
      console.warn('[GameSession] save callback failed', err);
    }
  }

  private stepPending(): void {
    if (this.pendingFinish) {
      const { outroKey, skipOutro } = this.pendingFinish;
      this.pendingFinish = null;
      void this.doFinish(outroKey, skipOutro);
      return;
    }
    if (this.pendingPhase !== null) {
      const next = this.pendingPhase;
      this.pendingPhase = null;
      if (next >= this.chapterDef.phases.length) {
        void this.doFinish(this.chapterDef.outroKey, false);
      } else {
        void this.enterPhase(next, { respawn: false });
      }
    }
  }

  private async doFinish(outroKey?: string, skipOutro = false): Promise<void> {
    if (this.finishing || this.disposed) return;
    this.finishing = true;
    this.mode = 'cutscene';
    this.busy = true;
    this.syncInput();
    this.cancelRadio();
    this.clearTransient();
    const key = outroKey ?? this.chapterDef.outroKey;
    if (!skipOutro && key) {
      const lines = RADIO[key] ?? [];
      if (lines.length) {
        try {
          await this.talk(key, { variant: 'radio', allowSkip: true });
        } catch {
          /* ignore */
        }
      }
    }
    if (this.disposed) return;
    this.mode = 'done';
    this.busy = false;
    this.syncInput();
    this.run.chapter = this.chapterId;
    this.run.archives = [...new Set(this.run.archives)];
    const out: RunSave = {
      ...this.run,
      archives: [...this.run.archives],
      personalNodes: [...this.run.personalNodes] as [boolean, boolean, boolean],
      updatedAt: Date.now(),
    };
    this.callbacks.onChapterComplete(out, this.chapterId);
  }

  /* ------------------------------------------------------------------ */
  /* Main loop                                                           */
  /* ------------------------------------------------------------------ */

  private update(dt: number): void {
    if (this.disposed) return;
    const simDt = this.paused ? 0 : dt;
    if (!this.paused) {
      this.time += dt;
      this.run.timeMs += dt * 1000;
    }

    if (this.camOverride) {
      if (this.time >= this.camOverride.until) {
        this.camOverride = null;
        if (this.hasCustomZoom) {
          this.hasCustomZoom = false;
          this.renderer.setZoom(600);
        }
      } else {
        this.renderer.setCameraFollow(this.camOverride.x, this.camOverride.y);
      }
    } else {
      const look = 34;
      const face = this.player?.facing ?? 1;
      this.renderer.setCameraFollow(this.player.x + face * look * 0.45, this.player.y + 18);
    }

    if (this.paused) {
      this.updateAtmosphereOnly(dt);
      return;
    }

    this.updateRadio(dt);

    if (this.mode === 'playing' && !this.busy) {
      this.phaseElapsed += dt;
      this.sectionTime += dt;
      this.updateLightning(dt);
      this.updateHeartbeat(simDt);
      this.updatePlayer(simDt);
      this.updateEnemies(simDt);
      this.updateNpcs(simDt);
      this.updateProjectiles(simDt);
      this.updateTraps(simDt);
      this.updateDecoys(simDt);
      this.updateMedkits(simDt);
      this.updateInteractables(simDt);
      this.updateFx(simDt);
      if (this.mode === 'playing') {
        try {
          this.currentPhase.update?.(this, simDt);
        } catch (err) {
          console.error('[GameSession] phase update failed', err);
          this.callbacks.onFatal?.(err);
        }
      }
      this.finalizePlayerVisual(simDt);
      for (const e of this.enemies) this.finalizeEnemyVisual(e, simDt);
      this.updateDanger(simDt);
      this.hudTimer -= simDt;
      if (this.hudTimer <= 0) {
        this.hudTimer = 1 / 30;
        this.updateHudNow();
      }
    } else {
      // Cutscene/dead/done: keep ambient visuals and gentle marker bob.
      this.updateFx(simDt);
      for (const e of this.enemies) this.finalizeEnemyVisual(e, simDt);
      this.finalizePlayerVisual(simDt);
      if (this.mode === 'dead') {
        this.deathTimer -= dt;
        this.updateFx(dt);
        if (this.deathTimer <= 0) {
          const phaseIndex = this.phaseIndex;
          this.mode = 'cutscene';
          this.busy = true;
          void this.enterPhase(phaseIndex, { respawn: true }).then(() => {
            if (!this.disposed) this.ui.showToast('已从检查点重新开始', 'info');
          });
        }
      }
    }

    if (this.mode !== 'dead' && !this.finishing) {
      this.stepPending();
    }
  }

  private updateAtmosphereOnly(dt: number): void {
    this.updateFx(dt);
  }

  private syncInput(): void {
    gameInput.setEnabled(this.mode === 'playing' && !this.paused && !this.busy && !this.finishing && !this.disposed);
  }

  private updateHeartbeat(dt: number): void {
    this.heartbeatTimer -= dt;
    if (this.heartbeatTimer > 0) return;
    const lowHp = this.player.hp <= 30;
    const highDanger = this.danger > 0.85;
    if (lowHp || highDanger) {
      this.heartbeatTimer = 0.9;
      this.audio.playSfx('heartbeat', { volume: lowHp ? 0.62 : 0.38 });
    } else {
      this.heartbeatTimer = 0.25;
    }
  }

  private updateLightning(dt: number): void {
    if (this.map.interior) return;
    this.lightningTimer -= dt;
    if (this.lightningTimer <= 0) {
      this.lightningTimer = 9 + Math.random() * 8;
      this.triggerLightning();
    }
  }

  triggerLightning(): void {
    this.renderer.flashScreen(0xcfe8ff, 0.38, 0.2);
    this.renderer.shake(4, 0.24);
    this.audio.playSfx('thunder', { volume: 0.6 });
  }

  private updateRadio(dt: number): void {
    if (this.radioQueue.length === 0) {
      if (this.radioLine) {
        this.radioLine = null;
        this.updateHudNow();
      }
      return;
    }
    const current = this.radioQueue[0];
    current.time -= dt;
    if (current.time <= 0) {
      this.radioQueue.shift();
      this.radioLine = this.radioQueue[0]?.line ?? null;
      if (this.radioLine) {
        this.audio.playSfx('radio', { volume: 0.5 });
        this.playRadioEntryVoice(this.radioQueue[0]);
      } else {
        this.audio.stopVoice();
      }
      this.updateHudNow();
    }
  }

  private cancelRadio(): void {
    this.radioQueue = [];
    this.radioLine = null;
    this.audio.stopVoice();
  }

  /* ------------------------------------------------------------------ */
  /* Player                                                              */
  /* ------------------------------------------------------------------ */

  private isHiddenAt(x: number, y: number): boolean {
    for (const z of this.map.hideZones) {
      if (pointInRect(x, y, z, -6)) return true;
    }
    return false;
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    const kit = CHARACTER_KITS[this.character];
    p.attackCooldown = Math.max(0, p.attackCooldown - dt);
    p.dodgeCooldown = Math.max(0, p.dodgeCooldown - dt);
    p.skillCooldown = Math.max(0, p.skillCooldown - dt);
    p.iframes = Math.max(0, p.iframes - dt);
    p.attackAnim = Math.max(0, p.attackAnim - dt);
    p.hurtFlash = Math.max(0, p.hurtFlash - dt);
    p.noiseTimer = Math.max(0, p.noiseTimer - dt);
    p.stepTimer = Math.max(0, p.stepTimer - dt);
    if (p.poisonTime > 0) {
      p.poisonTime = Math.max(0, p.poisonTime - dt);
      p.poisonTick -= dt;
      if (p.poisonTick <= 0) {
        p.poisonTick = 1;
        const dmg = this.character === 'sattler' ? 3 : 6;
        p.hp = Math.max(0, p.hp - dmg);
        this.audio.playSfx('hurt', { volume: 0.35 });
        if (p.hp <= 0) {
          this.handleDeath();
          return;
        }
      }
    }
    if (p.scanUntil > 0 && this.time > p.scanUntil) {
      p.scanUntil = 0;
      this.removeScanTrail();
    }

    // Interact.
    this.updateNearInteractable();
    if (gameInput.consumePress('interact')) {
      this.doInteract();
    }
    if (this.mode !== 'playing') return;

    // Dodge.
    if (gameInput.consumePress('dodge') && p.dodgeCooldown <= 0 && p.dodgeTime <= 0) {
      const mv = gameInput.getMove();
      let dx = mv.x;
      let dy = mv.y;
      if (Math.hypot(dx, dy) < 0.2) {
        dx = p.facing;
        dy = 0;
      }
      const dir = normalize(dx, dy);
      p.dodgeDirX = dir.x || p.facing;
      p.dodgeDirY = dir.y;
      p.dodgeTime = kit.dodge.duration;
      p.dodgeCooldown = kit.dodge.cooldown;
      p.iframes = Math.max(p.iframes, kit.dodge.iframes);
      this.audio.playSfx('dodge');
      this.emitNoise(p.x, p.y, 150);
      this.spawnRing(p.x, p.y, 0xffe3a3, 70, 0.3);
    }

    // Skill.
    if (gameInput.consumePress('skill') && p.skillCooldown <= 0) {
      this.useSkill();
    }
    if (this.mode !== 'playing') return;

    // Attack.
    const wantAttack = gameInput.consumePress('attack') || gameInput.isAttackHeld();
    if (wantAttack && p.attackCooldown <= 0 && p.dodgeTime <= 0) {
      this.playerAttack();
    }

    // Movement.
    const move = gameInput.getMove();
    const mag = Math.min(1, Math.hypot(move.x, move.y));
    p.moving = mag > 0.08;
    let speed = kit.speed * p.speedMul;
    if (this.character === 'malcolm' && this.decoys.length > 0) speed *= 1.15;
    if (p.poisonTime > 0) speed *= 0.9;
    let vx = 0;
    let vy = 0;
    if (p.dodgeTime > 0) {
      p.dodgeTime = Math.max(0, p.dodgeTime - dt);
      vx = p.dodgeDirX * kit.dodge.speed;
      vy = p.dodgeDirY * kit.dodge.speed;
      if (Math.abs(p.dodgeDirX) > 0.2) p.facing = p.dodgeDirX > 0 ? 1 : -1;
    } else {
      vx = move.x * speed;
      vy = move.y * speed;
      if (Math.abs(move.x) > 0.12) p.facing = move.x > 0 ? 1 : -1;
      if (mag > 0.1) p.aimAngle = Math.atan2(move.y, move.x);
    }
    const next = resolveCircle(p.x + vx * dt, p.y + vy * dt, 24, this.map.obstacles, this.bounds);
    p.x = next.x;
    p.y = next.y;

    // Hidden state + movement noise.
    const hiddenNow = this.isHiddenAt(p.x, p.y) && p.dodgeTime <= 0;
    if (hiddenNow !== p.hidden) {
      p.hidden = hiddenNow;
      if (hiddenNow) this.ui.showToast('进入隐蔽区域：恐龙更难发现你', 'info');
      this.updateHudNow();
    }
    if (p.moving && p.dodgeTime <= 0) {
      p.noiseTimer -= dt;
      p.stepTimer -= dt;
      if (p.noiseTimer <= 0) {
        p.noiseTimer = 0.36;
        this.emitNoise(p.x, p.y, p.hidden ? 58 : 132);
      }
      if (p.stepTimer <= 0) {
        p.stepTimer = 0.34;
        this.audio.playSfx('step', { volume: p.hidden ? 0.18 : 0.32, rate: 0.92 + Math.random() * 0.14 });
      }
    }

    // Medkit auto pickup handled in updateMedkits.
    this.updatePlayerFrame();
  }

  private updatePlayerFrame(): void {
    // Visual frame chosen in finalizePlayerVisual; kept for clarity.
  }

  private useSkill(): void {
    const p = this.player;
    const kit = CHARACTER_KITS[this.character];
    p.skillCooldown = kit.skill.cooldown;
    switch (this.character) {
      case 'grant':
        this.activateGrantScan();
        break;
      case 'sattler':
        this.activateSattlerHeal();
        break;
      case 'malcolm':
        this.activateMalcolmDecoy();
        break;
      case 'muldoon':
        this.activateMuldoonTrap();
        break;
    }
    this.updateHudNow();
  }

  private activateGrantScan(): void {
    const p = this.player;
    p.scanUntil = this.time + 8;
    this.audio.playSfx('skill_grant');
    this.spawnRing(p.x, p.y, 0xffd166, 190, 0.7);
    this.removeScanTrail();
    // Path trace toward the current waypoint.
    const target = this.waypoint ?? this.nearestMarkerTarget();
    if (target) {
      const path = this.nav.findPath({ x: p.x, y: p.y }, target);
      const points: Vec2[] = [{ x: p.x, y: p.y }, ...path];
      for (let i = 0; i < points.length - 1; i += 1) {
        const a = points[i];
        const b = points[i + 1];
        const steps = Math.max(1, Math.floor(dist(a.x, a.y, b.x, b.y) / 62));
        for (let s = 1; s <= steps; s += 1) {
          const t = s / steps;
          const x = a.x + (b.x - a.x) * t;
          const y = a.y + (b.y - a.y) * t;
          const spr = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: this.art.fx.glow.texture,
              color: 0xffd166,
              transparent: true,
              opacity: 0.65,
              depthTest: false,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
              toneMapped: false,
            }),
          );
          spr.scale.set(26, 26, 1);
          spr.position.set(x, y + 8, 10);
          spr.renderOrder = 2400;
          this.renderer.addToScene(spr);
          this.scanTrail.push(spr);
        }
      }
    }
    // Aura under each visible enemy to mark weak points.
    for (const e of this.enemies) {
      if (!e.alive || e.ai === 'ambient') continue;
      const aura = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.art.fx.glow.texture,
          color: 0xff8a3c,
          transparent: true,
          opacity: 0.4,
          depthTest: false,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        }),
      );
      aura.scale.set(100, 100, 1);
      aura.position.set(e.x, e.y + 12, 7);
      aura.renderOrder = 2390;
      aura.userData.follow = e.id;
      this.renderer.addToScene(aura);
      this.scanAuras.push(aura);
    }
    this.ui.showToast('猎食者直觉：足迹、弱点与线索已显形（8 秒）', 'success');
  }

  private nearestMarkerTarget(): Vec2 | null {
    let best: Vec2 | null = null;
    let bestD = Infinity;
    for (const item of this.interactables) {
      const d = dist(this.player.x, this.player.y, item.x, item.y);
      if (d < bestD) {
        bestD = d;
        best = { x: item.x, y: item.y };
      }
    }
    return best;
  }

  private removeScanTrail(): void {
    for (const s of this.scanTrail) {
      this.renderer.removeFromScene(s);
      (s.material as THREE.SpriteMaterial).dispose();
    }
    this.scanTrail = [];
    for (const s of this.scanAuras) {
      this.renderer.removeFromScene(s);
      (s.material as THREE.SpriteMaterial).dispose();
    }
    this.scanAuras = [];
  }

  private activateSattlerHeal(): void {
    const p = this.player;
    p.poisonTime = 0;
    p.poisonTick = 0;
    const before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + 40);
    this.audio.playSfx('skill_sattler');
    this.spawnRing(p.x, p.y, 0x9fdf9a, 140, 0.7);
    this.spawnSpark(p.x, p.y + 40, 0xb6f3a8, 10);
    this.ui.showToast(`急救处置：生命 +${Math.round(p.hp - before)}，已解毒`, 'success');
  }

  private activateMalcolmDecoy(): void {
    const p = this.player;
    const baseAngle = p.aimAngle;
    let tx = p.x + Math.cos(baseAngle) * 150;
    let ty = p.y + Math.sin(baseAngle) * 150;
    tx = clamp(tx, 70, this.map.width - 70);
    ty = clamp(ty, 70, this.map.height - 70);
    if (this.map.obstacles.some((o) => pointInRect(tx, ty, o, 16))) {
      tx = p.x + p.facing * 70;
      ty = p.y;
    }
    const pos = resolveCircle(tx, ty, 18, this.map.obstacles, this.bounds);
    for (const d of this.decoys) this.removeDecoy(d);
    const duration = this.run.personalNodes[0] ? 6 : 5;
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.art.fx.glow.texture,
        color: 0xff7a3c,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    glow.scale.set(180, 180, 1);
    glow.position.set(pos.x, pos.y + 20, 12);
    glow.renderOrder = 2410;
    const core = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.art.fx.glow.texture,
        color: 0xfff0c2,
        transparent: true,
        opacity: 0.95,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    core.scale.set(48, 48, 1);
    core.position.set(pos.x, pos.y + 24, 13);
    core.renderOrder = 2411;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(40, 48, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffa24c,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    );
    ring.position.set(pos.x, pos.y + 4, 6);
    ring.renderOrder = 2405;
    this.renderer.addToScene(glow);
    this.renderer.addToScene(core);
    this.renderer.addToScene(ring);
    this.decoys.push({ x: pos.x, y: pos.y, until: this.time + duration, radius: 340, glow, core, ring });
    this.audio.playSfx('skill_malcolm');
    this.spawnRing(pos.x, pos.y, 0xffa24c, 110, 0.45);
    this.ui.showToast('混沌诱饵已投出：恐龙会被吸引并互相攻击', 'info');
  }

  private removeDecoy(d: DecoyEntity): void {
    const idx = this.decoys.indexOf(d);
    if (idx >= 0) this.decoys.splice(idx, 1);
    this.renderer.removeFromScene(d.glow);
    this.renderer.removeFromScene(d.core);
    this.renderer.removeFromScene(d.ring);
    (d.glow.material as THREE.SpriteMaterial).dispose();
    (d.core.material as THREE.SpriteMaterial).dispose();
    d.ring.geometry.dispose();
    d.ring.material.dispose();
  }

  private activateMuldoonTrap(): void {
    const p = this.player;
    let tx = p.x + Math.cos(p.aimAngle) * 66;
    let ty = p.y + Math.sin(p.aimAngle) * 66;
    const maxTraps = this.run.personalNodes[0] ? 3 : 2;
    if (this.map.obstacles.some((o) => pointInRect(tx, ty, o, 18))) {
      tx = p.x;
      ty = p.y;
    }
    const pos = resolveCircle(tx, ty, 16, this.map.obstacles, this.bounds);
    while (this.traps.length >= maxTraps) {
      const old = this.traps.shift();
      if (old) this.removeTrap(old);
    }
    const sprite = makeGlyphSprite('trap', 38);
    sprite.position.set(pos.x, pos.y + 9, 9);
    sprite.renderOrder = 2420;
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.art.fx.glow.texture,
        color: 0xf2b33d,
        transparent: true,
        opacity: 0.35,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    glow.scale.set(100, 100, 1);
    glow.position.set(pos.x, pos.y + 6, 8);
    glow.renderOrder = 2415;
    this.renderer.addToScene(sprite);
    this.renderer.addToScene(glow);
    this.traps.push({ x: pos.x, y: pos.y, sprite, glow });
    this.audio.playSfx('skill_muldoon');
    this.spawnRing(pos.x, pos.y, 0xf2b33d, 70, 0.35);
    this.ui.showToast('猎场陷阱已布置', 'info');
  }

  private removeTrap(trap: TrapEntity): void {
    const idx = this.traps.indexOf(trap);
    if (idx >= 0) this.traps.splice(idx, 1);
    this.renderer.removeFromScene(trap.sprite);
    this.renderer.removeFromScene(trap.glow);
    (trap.sprite.material as THREE.SpriteMaterial).dispose();
    (trap.glow.material as THREE.SpriteMaterial).dispose();
  }

  private playerAttack(): void {
    const p = this.player;
    const kit = CHARACTER_KITS[this.character];
    const atk = kit.attack;
    p.attackCooldown = atk.cooldown;
    p.attackAnim = 0.22;
    p.aimAngle = p.aimAngle || (p.facing < 0 ? Math.PI : 0);

    // Auto-target nearest living enemy in range.
    let target: EnemyEntity | null = null;
    let bestD = Infinity;
    const searchRange = atk.kind === 'melee' ? atk.range + 46 : atk.range;
    for (const e of this.enemies) {
      if (!e.alive || e.ai === 'ambient' || e.state === 'retreat') continue;
      const d = dist(p.x, p.y, e.x, e.y);
      if (d > searchRange + e.radius * 0.4) continue;
      if (atk.kind === 'ranged' && !hasLineOfSight(p.x, p.y, e.x, e.y, this.map.obstacles)) {
        // Still allow shooting nearby targets; only skip far blocked ones.
        if (d > 170) continue;
      }
      if (d < bestD) {
        bestD = d;
        target = e;
      }
    }
    if (target) {
      p.aimAngle = Math.atan2(target.y - p.y, target.x - p.x);
      if (Math.abs(target.x - p.x) > 6) p.facing = target.x > p.x ? 1 : -1;
    } else if (p.moving) {
      // aimAngle already updated by movement direction.
    } else {
      p.aimAngle = p.facing < 0 ? Math.PI : 0;
    }

    this.emitNoise(p.x, p.y, atk.noise);

    if (atk.kind === 'melee') {
      this.audio.playSfx(this.character === 'grant' ? 'hammer' : 'hit', { volume: 0.6 });
      this.spawnArc(p.x, p.y + 12, p.aimAngle, atk.range, atk.arc, this.character === 'grant' ? 0xffd166 : 0xa8f0d0);
      const hitIds: number[] = [];
      for (const e of this.enemies) {
        if (!e.alive || e.ai === 'ambient' || e.state === 'retreat') continue;
        const d = dist(p.x, p.y, e.x, e.y);
        if (d > atk.range + e.radius) continue;
        const ang = Math.atan2(e.y - p.y, e.x - p.x);
        let diff = Math.abs(ang - p.aimAngle);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff > atk.arc / 2 + 0.22) continue;
        hitIds.push(e.id);
        this.hitEnemy(e, atk.damage, atk.stagger, p.aimAngle);
      }
      if (hitIds.length > 0) {
        this.shakeCamera(2.4, 0.12);
      }
    } else {
      this.audio.playSfx(this.character === 'muldoon' ? 'tranq' : 'flare', { volume: 0.55 });
      const speed = atk.projectileSpeed;
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.art.fx.glow.texture,
          color: this.character === 'muldoon' ? 0xb9f0d0 : 0xffa24c,
          transparent: true,
          opacity: 0.95,
          depthTest: false,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        }),
      );
      const size = this.character === 'muldoon' ? 24 : 34;
      sprite.scale.set(size, size, 1);
      const startX = p.x + Math.cos(p.aimAngle) * 36;
      const startY = p.y + 40 + Math.sin(p.aimAngle) * 36;
      sprite.position.set(startX, startY, 14);
      sprite.renderOrder = 2430;
      this.renderer.addToScene(sprite);
      this.projectiles.push({
        x: startX,
        y: startY,
        vx: Math.cos(p.aimAngle) * speed,
        vy: Math.sin(p.aimAngle) * speed,
        life: atk.range / speed + 0.12,
        owner: 'player',
        damage: atk.damage,
        stagger: atk.stagger,
        poison: false,
        radius: 16,
        sprite,
      });
      this.spawnSpark(startX, startY, this.character === 'muldoon' ? 0xb9f0d0 : 0xffa24c, 4);
    }
  }

  private spawnArc(x: number, y: number, angle: number, range: number, arc: number, color: number): void {
    const geo = new THREE.RingGeometry(Math.max(24, range * 0.35), range, 28, 1, 0, arc);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, 12);
    mesh.rotation.z = angle - arc / 2;
    mesh.renderOrder = 2450;
    this.renderer.addToScene(mesh);
    this.arcs.push({ mesh, t: 0, dur: 0.2 });
  }

  /* ------------------------------------------------------------------ */
  /* Enemy AI                                                            */
  /* ------------------------------------------------------------------ */

  private enemyCanSeePlayer(e: EnemyEntity): boolean {
    if (!e.alive || e.state === 'retreat' || e.state === 'trapped') return false;
    const p = this.player;
    const d = dist(e.x, e.y, p.x, p.y);
    const tuning = this.tuningFor(e.kind);
    if (d > tuning.sightRange) return false;
    if (p.hidden && d > 70) return false;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const ang = Math.atan2(dy, dx);
    const facingAng = e.faceX >= 0 ? 0 : Math.PI;
    let diff = Math.abs(ang - facingAng);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (d > 74 && diff > tuning.sightHalfAngle) return false;
    return hasLineOfSight(e.x, e.y + 30, p.x, p.y + 30, this.map.obstacles);
  }

  private tuningFor(kind: DinoSpecies) {
    if (kind === 'raptor' || kind === 'dilophosaurus' || kind === 'trex' || kind === 'gallimimus') return ENEMY_TUNING[kind];
    return DEFAULT_ENEMY;
  }

  private emitNoise(x: number, y: number, radius: number): void {
    for (const e of this.enemies) {
      if (!e.alive || e.ai === 'scripted' || e.ai === 'ambient') continue;
      if (e.state === 'retreat' || e.state === 'trapped') continue;
      const tuning = this.tuningFor(e.kind);
      const hear = Math.min(radius, tuning.hearingRange);
      if (hear <= 0) continue;
      if (dist(e.x, e.y, x, y) <= hear) {
        e.lastKnown = { x, y };
        if (!e.aggro && e.state !== 'windup' && e.state !== 'recover') {
          e.state = 'search';
          e.stateT = 0;
          e.alert = Math.max(e.alert, 0.5);
        }
      }
    }
  }

  private alertPack(leader: EnemyEntity): void {
    for (const e of this.enemies) {
      if (e === leader || !e.alive || e.ai !== 'stalker') continue;
      if (e.state === 'retreat' || e.state === 'trapped') continue;
      if (dist(e.x, e.y, leader.x, leader.y) < 390 && !e.aggro) {
        e.lastKnown = { x: this.player.x, y: this.player.y };
        if (e.state === 'patrol' || e.state === 'search' || e.state === 'suspicious') {
          e.state = 'search';
          e.alert = Math.max(e.alert, 0.55);
        }
      }
    }
  }

  private updateEnemies(dt: number): void {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.ai === 'ambient' || e.ai === 'scripted') {
        continue;
      }
      if (e.state === 'trapped') {
        if (this.time >= e.trappedUntil) {
          e.state = e.aggro ? 'chase' : 'patrol';
          e.cooldown = Math.max(e.cooldown, 0.5);
        }
        continue;
      }
      if (e.state === 'retreat') {
        this.updateRetreat(e, dt);
        continue;
      }
      if (e.state === 'windup') {
        e.stateT -= dt;
        const dx = this.player.x - e.x;
        const dy = this.player.y - e.y;
        if (Math.abs(dx) > 4) e.faceX = dx >= 0 ? 1 : -1;
        if (e.stateT <= 0) {
          this.executeEnemyAttack(e);
        }
        continue;
      }
      if (e.state === 'recover') {
        e.stateT -= dt;
        if (e.stateT <= 0) {
          e.state = e.aggro ? 'chase' : 'patrol';
        }
        continue;
      }

      // Lure by Malcolm's decoy.
      const decoy = this.activeDecoy();
      if (decoy && dist(e.x, e.y, decoy.x, decoy.y) <= decoy.radius) {
        this.updateLuredEnemy(e, decoy, dt);
        continue;
      }
      if (e.state === 'lured' || e.state === 'fight') {
        e.state = e.aggro ? 'chase' : 'patrol';
      }

      const tuning = this.tuningFor(e.kind);
      const sees = this.enemyCanSeePlayer(e);
      if (sees) {
        e.lastKnown = { x: this.player.x, y: this.player.y };
        e.lostSightT = 0;
        e.alert = 1;
        if (!e.aggro) {
          e.aggro = true;
          if (e.kind === 'trex') {
            this.audio.playSfx('roar_trex', { volume: 0.85 });
            this.shakeCamera(10, 0.5);
          } else if (e.kind === 'raptor') {
            this.audio.playSfx('roar_raptor', { volume: 0.55 });
            this.alertPack(e);
          } else if (e.kind === 'dilophosaurus') {
            this.audio.playSfx('bark_dilo', { volume: 0.6 });
          }
        }
      }

      if (e.aggro) {
        const d = dist(e.x, e.y, this.player.x, this.player.y);
        const los = hasLineOfSight(e.x, e.y + 30, this.player.x, this.player.y + 30, this.map.obstacles);
        // Attack?
        if (e.cooldown <= 0) {
          const canStart = e.kind === 'dilophosaurus' ? d <= tuning.attackRange && los : d <= tuning.attackRange && los;
          if (canStart) {
            e.state = 'windup';
            e.stateT = tuning.windup;
            e.cooldown = tuning.cooldown;
            const dx = this.player.x - e.x;
            if (Math.abs(dx) > 3) e.faceX = dx >= 0 ? 1 : -1;
            if (e.kind === 'raptor') this.audio.playSfx('roar_raptor', { volume: 0.35, rate: 1.15 });
            if (e.kind === 'trex') this.audio.playSfx('roar_trex', { volume: 0.55 });
            if (e.kind === 'dilophosaurus') this.audio.playSfx('bark_dilo', { volume: 0.45, rate: 1.1 });
            continue;
          }
        }
        if (!sees) {
          e.lostSightT += dt;
          const lk = e.lastKnown;
          if (lk) {
            const reached = this.moveEnemyToward(e, lk.x, lk.y, tuning.chaseSpeed * 0.86, dt);
            if (e.alert > 0) e.alert = Math.max(0.5, e.alert - dt * 0.15);
            const giveUp = e.kind === 'trex' ? 3.8 : 2.4;
            if ((reached && e.lostSightT > 0.8) || e.lostSightT > giveUp) {
              e.aggro = false;
              e.state = 'search';
              e.stateT = 0.6;
              e.alert = 0.35;
            }
          } else {
            e.aggro = false;
            e.state = 'patrol';
          }
          continue;
        }
        // Chase/attack.
        e.alert = 1;
        if (e.kind === 'trex') {
          if (e.cooldown <= 0 && d <= tuning.attackRange) {
            e.state = 'windup';
            e.stateT = tuning.windup;
            e.cooldown = tuning.cooldown;
            this.audio.playSfx('roar_trex', { volume: 0.5, rate: 1.05 });
            continue;
          }
          this.moveEnemyDirect(e, this.player.x, this.player.y, tuning.chaseSpeed, dt);
        } else if (e.kind === 'dilophosaurus') {
          if (d < 120 && e.cooldown > 0.5) {
            // Back away while preparing the next spit.
            const dx = e.x - this.player.x;
            const dy = e.y - this.player.y;
            const dir = normalize(dx, dy);
            const pos = resolveCircle(e.x + dir.x * tuning.chaseSpeed * 0.7 * dt, e.y + dir.y * tuning.chaseSpeed * 0.7 * dt, e.radius, this.map.obstacles, this.bounds);
            e.x = pos.x;
            e.y = pos.y;
            e.faceX = this.player.x >= e.x ? 1 : -1;
          } else if (d > 150) {
            this.moveEnemyToward(e, this.player.x, this.player.y, tuning.chaseSpeed, dt);
          } else {
            if (Math.abs(this.player.x - e.x) > 4) e.faceX = this.player.x > e.x ? 1 : -1;
          }
        } else {
          if (d > tuning.attackRange * 0.8) {
            this.moveEnemyToward(e, this.player.x, this.player.y, tuning.chaseSpeed, dt);
          } else if (Math.abs(this.player.x - e.x) > 4) {
            e.faceX = this.player.x > e.x ? 1 : -1;
          }
        }
        continue;
      }

      // Not aggro: search / investigate / patrol.
      e.alert = Math.max(0, e.alert - dt * 0.2);
      if (e.state === 'search') {
        e.stateT += dt;
        const lk = e.lastKnown;
        if (lk) {
          const reached = this.moveEnemyToward(e, lk.x, lk.y, tuning.speed * 1.15, dt);
          if (reached || e.stateT > 5) {
            e.state = 'patrol';
            e.stateT = 0;
            e.alert = 0;
          }
        } else {
          e.state = 'patrol';
        }
        continue;
      }
      // Patrol.
      if (e.kind === 'raptor' || e.kind === 'dilophosaurus' || e.kind === 'trex') {
        if (e.patrol.length > 0) {
          if (e.patrolWait > 0) {
            e.patrolWait -= dt;
            continue;
          }
          const target = e.patrol[e.patrolIdx % e.patrol.length];
          const reached = this.moveEnemyToward(e, target.x, target.y, tuning.speed, dt);
          if (reached) {
            e.patrolIdx = (e.patrolIdx + 1) % e.patrol.length;
            e.patrolWait = 0.8 + Math.random() * 1.2;
          }
        } else {
          if (Math.abs(e.home.x - e.x) > 12 || Math.abs(e.home.y - e.y) > 12) {
            this.moveEnemyToward(e, e.home.x, e.home.y, tuning.speed * 0.8, dt);
          }
        }
      }
    }
  }

  private activeDecoy(): DecoyEntity | null {
    for (const d of this.decoys) {
      if (this.time < d.until) return d;
    }
    return null;
  }

  private updateLuredEnemy(e: EnemyEntity, decoy: DecoyEntity, dt: number): void {
    e.aggro = Math.max(e.aggro ? 1 : 0, 0) > 0;
    e.alert = 0.4;
    if (e.state !== 'lured' && e.state !== 'fight') {
      e.state = 'lured';
      e.stateT = 0;
    }
    const d = dist(e.x, e.y, decoy.x, decoy.y);
    if (d > 92) {
      this.moveEnemyToward(e, decoy.x, decoy.y, this.tuningFor(e.kind).chaseSpeed * 0.82, dt);
    } else {
      e.faceX = decoy.x >= e.x ? 1 : -1;
      // Multiple dinos near the decoy turn on each other.
      let others = 0;
      for (const o of this.enemies) {
        if (o === e || !o.alive || o.ai === 'ambient') continue;
        if (dist(o.x, o.y, decoy.x, decoy.y) <= 165 && (o.state === 'lured' || o.state === 'fight')) others += 1;
      }
      if (others > 0) {
        e.state = 'fight';
        e.fightTimer -= dt;
        if (e.fightTimer <= 0) {
          e.fightTimer = 0.7 + Math.random() * 0.4;
          e.stateT = 0.35;
          this.spawnSpark(e.x + (Math.random() * 30 - 15), e.y + e.height * 0.45, 0xffb45a, 4);
          if (!e.invulnerable) {
            e.hp = Math.max(1, e.hp - 4);
            e.hitFlash = 0.12;
          }
          this.audio.playSfx('hit', { volume: 0.25, rate: 1.2 });
        }
      } else {
        e.state = 'lured';
      }
      // Face nearest other lured dino for visual brawling.
      if (e.state === 'fight') {
        let nearest: EnemyEntity | null = null;
        let nd = 170;
        for (const o of this.enemies) {
          if (o === e || !o.alive || (o.state !== 'lured' && o.state !== 'fight')) continue;
          const od = dist(e.x, e.y, o.x, o.y);
          if (od < nd) {
            nd = od;
            nearest = o;
          }
        }
        if (nearest) e.faceX = nearest.x >= e.x ? 1 : -1;
      }
    }
    if (this.time >= decoy.until) {
      e.state = e.aggro ? 'chase' : 'patrol';
    }
  }

  private updateRetreat(e: EnemyEntity, dt: number): void {
    e.stateT -= dt;
    const dx = e.x - this.player.x;
    const dy = e.y - this.player.y;
    const dir = normalize(dx, dy);
    const pos = resolveCircle(e.x + dir.x * 240 * dt, e.y + dir.y * 240 * dt, e.radius, this.map.obstacles, this.bounds);
    e.x = pos.x;
    e.y = pos.y;
    if (Math.abs(dir.x) > 0.05) e.faceX = dir.x >= 0 ? 1 : -1;
    e.view.setAlpha(Math.max(0, e.baseAlpha * Math.min(1, e.stateT / 0.8)));
    if (e.stateT <= 0) {
      e.alive = false;
    }
  }

  private executeEnemyAttack(e: EnemyEntity): void {
    const tuning = this.tuningFor(e.kind);
    const p = this.player;
    const d = dist(e.x, e.y, p.x, p.y);
    if (e.kind === 'dilophosaurus') {
      this.audio.playSfx('spit', { volume: 0.65 });
      const baseAng = Math.atan2(p.y - e.y, p.x - e.x);
      const offsets = [-0.13, 0.13];
      for (const off of offsets) {
        const ang = baseAng + off;
        const sprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.art.fx.glow.texture,
            color: 0xb8e36b,
            transparent: true,
            opacity: 0.95,
            depthTest: false,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            toneMapped: false,
          }),
        );
        sprite.scale.set(28, 28, 1);
        const sx = e.x + Math.cos(ang) * 38;
        const sy = e.y + e.height * 0.48 + Math.sin(ang) * 38;
        sprite.position.set(sx, sy, 14);
        sprite.renderOrder = 2430;
        this.renderer.addToScene(sprite);
        this.projectiles.push({
          x: sx,
          y: sy,
          vx: Math.cos(ang) * 330,
          vy: Math.sin(ang) * 330,
          life: 2.3,
          owner: 'enemy',
          damage: tuning.attackDamage,
          stagger: 0,
          poison: true,
          radius: 24,
          sprite,
        });
      }
      e.state = 'recover';
      e.stateT = tuning.recover;
      return;
    }
    // Raptor / T-Rex melee.
    e.state = 'recover';
    e.stateT = tuning.recover;
    e.stateT = tuning.recover;
    const hitRange = e.kind === 'trex' ? tuning.attackRange + 46 : tuning.attackRange + 34;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    if (e.kind === 'trex') {
      this.audio.playSfx('roar_trex', { volume: 0.6, rate: 0.9 });
      this.shakeCamera(9, 0.35);
      this.spawnRing(e.x + Math.cos(e.faceX >= 0 ? 0 : Math.PI) * 120, e.y, 0xffa24c, 150, 0.4);
    }
    if (d <= hitRange) {
      this.damagePlayer(tuning.attackDamage, { source: e.kind });
      if (e.kind === 'trex') {
        this.spawnSpark(p.x, p.y + 40, 0xffb45a, 12);
      }
    } else {
      this.spawnSpark(e.x + e.faceX * 60, e.y + 40, 0xffcf7a, 4);
    }
  }

  private moveEnemyDirect(e: EnemyEntity, tx: number, ty: number, speed: number, dt: number): void {
    const dir = normalize(tx - e.x, ty - e.y);
    if (dir.x === 0 && dir.y === 0) return;
    if (Math.abs(dir.x) > 0.05) e.faceX = dir.x >= 0 ? 1 : -1;
    const pos = resolveCircle(e.x + dir.x * speed * dt, e.y + dir.y * speed * dt, e.radius, this.map.obstacles, this.bounds);
    e.x = pos.x;
    e.y = pos.y;
  }

  private moveEnemyToward(e: EnemyEntity, tx: number, ty: number, speed: number, dt: number): boolean {
    const d = dist(e.x, e.y, tx, ty);
    if (d < 18) return true;
    // Direct steering when there is a clear line of sight.
    if (hasLineOfSight(e.x, e.y + 26, tx, ty + 26, this.map.obstacles)) {
      e.path = [];
      this.moveEnemyDirect(e, tx, ty, speed, dt);
      return dist(e.x, e.y, tx, ty) < 22;
    }
    e.pathTimer -= dt;
    if (e.pathTimer <= 0 || e.path.length === 0 || e.pathIdx >= e.path.length) {
      e.path = this.nav.findPath({ x: e.x, y: e.y }, { x: tx, y: ty });
      e.pathIdx = 0;
      e.pathTimer = 0.4 + Math.random() * 0.25;
    }
    let dir = normalize(tx - e.x, ty - e.y);
    if (e.pathIdx < e.path.length) {
      const wp = e.path[e.pathIdx];
      const wd = dist(e.x, e.y, wp.x, wp.y);
      if (wd < 24) {
        e.pathIdx += 1;
      } else {
        dir = normalize(wp.x - e.x, wp.y - e.y);
      }
    }
    if (dir.x === 0 && dir.y === 0) return false;
    if (Math.abs(dir.x) > 0.05) e.faceX = dir.x >= 0 ? 1 : -1;
    const beforeX = e.x;
    const beforeY = e.y;
    const pos = resolveCircle(e.x + dir.x * speed * dt, e.y + dir.y * speed * dt, e.radius, this.map.obstacles, this.bounds);
    e.x = pos.x;
    e.y = pos.y;
    const moved = Math.hypot(e.x - beforeX, e.y - beforeY);
    if (moved < speed * dt * 0.2) {
      e.stuckT += dt;
      if (e.stuckT > 0.6) {
        e.stuckT = 0;
        e.path = [];
        e.pathTimer = 0;
      }
    } else {
      e.stuckT = 0;
    }
    return dist(e.x, e.y, tx, ty) < 24;
  }

  private hitEnemy(e: EnemyEntity, amount: number, stagger: number, fromAngle: number): void {
    if (!e.alive || e.state === 'retreat') return;
    if (e.invulnerable) {
      this.spawnSpark(e.x, e.y + e.height * 0.5, 0xfff0c2, 6);
      this.audio.playSfx('hit', { volume: 0.3, rate: 0.7 });
      if (e.kind === 'trex') {
        e.hitFlash = 0.08;
        this.shakeCamera(3, 0.18);
      }
      return;
    }
    let dmg = amount;
    if (this.character === 'muldoon' && (e.state === 'trapped' || e.state === 'recover')) dmg *= 1.35;
    e.hp -= dmg;
    e.hitFlash = 0.16;
    e.aggro = true;
    e.lastKnown = { x: this.player.x, y: this.player.y };
    e.alert = 1;
    if (e.state === 'patrol' || e.state === 'search' || e.state === 'suspicious' || e.state === 'lured') {
      e.state = 'chase';
    }
    // Interrupt wind-ups with heavy hits.
    if (e.state === 'windup' && stagger >= 18) {
      e.state = 'recover';
      e.stateT = 0.45;
      e.cooldown = Math.max(e.cooldown, 0.85);
      this.spawnSpark(e.x, e.y + e.height * 0.55, 0xffe3a3, 6);
    }
    this.audio.playSfx('hit', { volume: 0.5 });
    this.spawnSpark(e.x, e.y + e.height * 0.5, 0xffd166, 6);
    this.shakeCamera(1.6, 0.1);
    if (this.character === 'grant') {
      // Strong hammer knockback.
      const dir = normalize(e.x - this.player.x, e.y - this.player.y);
      const pos = resolveCircle(e.x + dir.x * 26, e.y + dir.y * 26, e.radius, this.map.obstacles, this.bounds);
      e.x = pos.x;
      e.y = pos.y;
    }
    void fromAngle;
    if (e.hp <= 0) {
      this.repelEnemy(e);
    }
  }

  private repelEnemy(e: EnemyEntity): void {
    e.state = 'retreat';
    e.stateT = 1.25;
    e.aggro = false;
    e.hp = 0;
    e.alert = 0;
    e.cooldown = 999;
    this.audio.playSfx(e.kind === 'raptor' ? 'roar_raptor' : 'bark_dilo', { volume: 0.5, rate: 1.25 });
    this.spawnRing(e.x, e.y, 0xffd166, 110, 0.5);
    this.ui.showToast(e.kind === 'raptor' ? '迅猛龙被击退了' : e.kind === 'dilophosaurus' ? '双脊龙被击退了' : '恐龙被击退了', 'success');
    try {
      e.onRepelled?.();
    } catch (err) {
      console.warn('[GameSession] onRepelled failed', err);
    }
    if (this.currentWaypointIsEnemy(e)) this.updateHudNow();
  }

  private currentWaypointIsEnemy(_e: EnemyEntity): boolean {
    return false;
  }

  private finalizeEnemyVisual(e: EnemyEntity, dt: number, initial = false): void {
    const view = e.view;
    const shadow = e.shadow;
    if (!e.alive) {
      view.mesh.visible = false;
      shadow.mesh.visible = false;
      e.glyph.visible = false;
      e.barBg.visible = false;
      e.barFill.visible = false;
      return;
    }
    view.mesh.visible = true;
    shadow.mesh.visible = true;
    const moved = Math.hypot(e.x - e.prevX, e.y - e.prevY);
    const moving = initial ? false : moved > 1.5 || e.ai === 'stalker' || e.ai === 'trex' ? moved > 1.5 : false;
    const frames = this.art.dinos[e.kind];
    let frame: LoadedSprite = frames.idle;
    if (e.state === 'windup' || e.state === 'attack') frame = frames.attack ?? frames.idle;
    else if (moving) frame = frames.move ?? frames.idle;
    if (e.ai === 'scripted') {
      if (e.state === 'attack') frame = frames.attack ?? frames.idle;
      else if (moving) frame = frames.move ?? frames.idle;
    }
    if (view.sprite !== frame) view.setFrame(frame);
    view.setFlip(e.faceX < 0);
    const bob = moving ? Math.abs(Math.sin(this.time * 12 + e.id)) * 3 : Math.sin(this.time * 2.2 + e.id) * 1.2;
    view.setPosition(e.x, e.y + bob);
    let order = this.renderer.depthForY(e.y, 10);
    view.setRenderOrder(order);
    let alpha = e.baseAlpha;
    if (e.state === 'trapped') alpha *= 0.86;
    if (e.hitFlash > 0) {
      view.setColor(0xffb0a0);
    } else if (e.state === 'windup') {
      view.setColor(0xffd0b8);
    } else if (e.state === 'trapped') {
      view.setColor(0x9fe0d0);
    } else if (e.state === 'lured' || e.state === 'fight') {
      view.setColor(0xffc78c);
    } else {
      view.setColor(0xffffff);
    }
    if (e.ai === 'scripted' || e.ai === 'ambient') alpha = e.baseAlpha;
    view.setAlpha(alpha);
    shadow.setPosition(e.x, e.y - 4);
    shadow.setAlpha(0.58 * alpha);
    shadow.setRenderOrder(45);

    // Glyph / awareness icons.
    const showGlyph = e.ai === 'stalker' || e.ai === 'trex';
    let kind: GlyphKind | null = null;
    if (showGlyph) {
      if (e.state === 'windup' || e.state === 'chase' || e.aggro) kind = 'alert';
      else if (e.state === 'search' || e.state === 'suspicious' || e.alert > 0.25) kind = 'question';
      if (e.state === 'trapped' || e.state === 'retreat') kind = null;
    }
    if (kind) {
      const tex = makeGlyphTexture(kind);
      const mat = e.glyph.material as THREE.SpriteMaterial;
      if (mat.map !== tex) {
        mat.map = tex;
        mat.needsUpdate = true;
      }
      e.glyph.visible = true;
      e.glyphKind = kind;
      const gy = e.y + e.height * (e.kind === 'trex' ? 0.78 : 0.95) + 10 + Math.sin(this.time * 4 + e.id) * 3;
      e.glyph.position.set(e.x, gy, 16);
      e.glyph.renderOrder = 2660;
    } else {
      e.glyph.visible = false;
      e.glyphKind = null;
    }

    // Damage / stagger bar for stalkers.
    const showBar = showGlyph && !e.invulnerable && e.hp < e.maxHp && e.hp > 0 && e.state !== 'retreat';
    e.barBg.visible = showBar;
    e.barFill.visible = showBar;
    if (showBar) {
      const w = e.kind === 'trex' ? 90 : 58;
      const y = e.y + e.height * (e.kind === 'trex' ? 0.82 : 0.99) + 22;
      const ratio = clamp(e.hp / e.maxHp, 0, 1);
      e.barBg.position.set(e.x, y, 15);
      e.barBg.scale.set(w + 4, 8, 1);
      e.barBg.renderOrder = 2640;
      e.barFill.position.set(e.x - (w * (1 - ratio)) / 2, y, 16);
      e.barFill.scale.set(w * ratio, 4, 1);
      e.barFill.renderOrder = 2641;
    }
    e.prevX = e.x;
    e.prevY = e.y;
    void dt;
  }

  private updateNpcs(_dt: number): void {
    for (const npc of this.npcs) {
      npc.view.setPosition(npc.x, npc.y + Math.sin(this.time * 2 + npc.x) * 1.2);
      npc.view.setFlip(npc.faceX < 0);
      npc.view.setRenderOrder(this.renderer.depthForY(npc.y, 8));
      npc.shadow.setPosition(npc.x, npc.y - 3);
    }
  }

  private updateDanger(dt: number): void {
    let target = 0;
    for (const e of this.enemies) {
      if (!e.alive || e.ai === 'ambient') continue;
      if (e.state === 'retreat' || e.state === 'trapped') continue;
      if (e.aggro || e.state === 'chase' || e.state === 'windup') target = Math.max(target, 1);
      else if (e.state === 'search' || e.state === 'suspicious' || e.alert > 0.25) target = Math.max(target, 0.5);
    }
    this.danger += (target - this.danger) * Math.min(1, dt * 4);
  }

  /* ------------------------------------------------------------------ */
  /* Projectiles / traps / decoys / medkits / interactables              */
  /* ------------------------------------------------------------------ */

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.sprite.position.set(pr.x, pr.y, 14);
      let remove = pr.life <= 0;
      if (!remove) {
        if (pr.x < 20 || pr.y < 20 || pr.x > this.map.width - 20 || pr.y > this.map.height - 20) remove = true;
      }
      if (!remove) {
        for (const o of this.map.obstacles) {
          if (pointInRect(pr.x, pr.y, o, 8)) {
            remove = true;
            this.spawnSpark(pr.x, pr.y, pr.owner === 'enemy' ? 0xb8e36b : 0xffd166, 4);
            break;
          }
        }
      }
      if (!remove) {
        if (pr.owner === 'player') {
          for (const e of this.enemies) {
            if (!e.alive || e.ai === 'ambient' || e.state === 'retreat') continue;
            if (e.kind === 'gallimimus' || e.kind === 'brachiosaurus' || e.kind === 'triceratops') continue;
            const hitDist = e.kind === 'trex' ? 70 : Math.max(30, e.radius + 10);
            if (dist(pr.x, pr.y, e.x, e.y + e.height * 0.38) <= hitDist || dist(pr.x, pr.y, e.x, e.y) <= hitDist) {
              this.hitEnemy(e, pr.damage, pr.stagger, Math.atan2(pr.vy, pr.vx));
              remove = true;
              break;
            }
          }
        } else {
          if (dist(pr.x, pr.y, this.player.x, this.player.y + 38) <= pr.radius + 12) {
            if (this.player.iframes <= 0) {
              this.damagePlayer(pr.damage, { poison: pr.poison, source: 'spit' });
            }
            this.spawnSpark(pr.x, pr.y, 0xb8e36b, 6);
            remove = true;
          }
        }
      }
      if (remove) {
        this.renderer.removeFromScene(pr.sprite);
        (pr.sprite.material as THREE.SpriteMaterial).dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateTraps(dt: number): void {
    for (let i = this.traps.length - 1; i >= 0; i -= 1) {
      const trap = this.traps[i];
      trap.sprite.position.y = trap.y + 9 + Math.sin(this.time * 3 + i) * 2;
      trap.glow.material.opacity = 0.28 + Math.sin(this.time * 4 + i) * 0.08;
      let consumed = false;
      for (const e of this.enemies) {
        if (!e.alive || e.ai === 'ambient' || e.ai === 'scripted') continue;
        if (e.state === 'retreat' || e.state === 'trapped') continue;
        if (dist(e.x, e.y, trap.x, trap.y) <= (e.kind === 'trex' ? 46 : 44)) {
          consumed = true;
          if (e.kind === 'trex') {
            this.spawnSpark(trap.x, trap.y + 20, 0xfff0c2, 10);
            this.audio.playSfx('zap', { volume: 0.4 });
            this.ui.showToast('陷阱对霸王龙无效——它太大了', 'danger');
          } else {
            e.state = 'trapped';
            e.trappedUntil = this.time + 3;
            e.stateT = 3;
            e.aggro = true;
            e.alert = 1;
            e.lastKnown = { x: this.player.x, y: this.player.y };
            e.cooldown = 0.8;
            this.audio.playSfx('trap', { volume: 0.7 });
            this.shakeCamera(5, 0.25);
            this.spawnRing(trap.x, trap.y, 0xffd166, 100, 0.5);
            this.ui.showToast(e.kind === 'raptor' ? '迅猛龙被陷阱禁锢了 3 秒！' : '恐龙被陷阱禁锢了 3 秒！', 'success');
            try {
              e.onTrapped?.();
            } catch (err) {
              console.warn('[GameSession] onTrapped failed', err);
            }
            if (this.character === 'muldoon' && this.chapterId === 2 && e.kind === 'raptor' && !this.run.personalNodes[1]) {
              this.completePersonalNode(1);
            }
          }
          break;
        }
      }
      if (consumed) {
        this.removeTrap(trap);
      }
    }
    void dt;
  }

  private updateDecoys(dt: number): void {
    void dt;
    for (let i = this.decoys.length - 1; i >= 0; i -= 1) {
      const d = this.decoys[i];
      if (this.time >= d.until) {
        this.spawnSpark(d.x, d.y + 20, 0xffa24c, 10);
        this.removeDecoy(d);
        continue;
      }
      const pulse = 0.85 + Math.sin(this.time * 12) * 0.15;
      d.glow.scale.set(180 * pulse, 180 * pulse, 1);
      d.core.scale.set(48 * pulse, 48 * pulse, 1);
      d.ring.scale.setScalar(1 + Math.sin(this.time * 6) * 0.12);
      d.ring.material.opacity = 0.55 + Math.sin(this.time * 6) * 0.25;
    }
  }

  private updateMedkits(dt: number): void {
    for (let i = this.medkits.length - 1; i >= 0; i -= 1) {
      const m = this.medkits[i];
      m.sprite.position.y = m.y + 8 + Math.sin(this.time * 3 + m.x) * 3;
      const glow = m.sprite.userData.glow as THREE.Sprite | undefined;
      if (glow) {
        glow.position.y = m.y + 4;
        const base = (glow.userData.baseOpacity as number) ?? 0.28;
        glow.material.opacity = base + Math.sin(this.time * 4 + m.x) * 0.08;
      }
      if (dist(this.player.x, this.player.y, m.x, m.y) < 56) {
        const heal = this.character === 'sattler' ? 52 : 35;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
        this.audio.playSfx('pickup');
        this.ui.showToast(`医疗包：生命 +${heal}`, 'success');
        this.spawnRing(m.x, m.y, 0xffd166, 80, 0.45);
        this.renderer.removeFromScene(m.sprite);
        (m.sprite.material as THREE.SpriteMaterial).dispose();
        if (glow) {
          this.renderer.removeFromScene(glow);
          (glow.material as THREE.SpriteMaterial).dispose();
        }
        this.medkits.splice(i, 1);
        this.updateHudNow();
      }
    }
    void dt;
  }

  private updateInteractables(dt: number): void {
    const p = this.player;
    let best: Interactable | null = null;
    let bestScore = Infinity;
    for (const item of this.interactables) {
      const enabled = this.isInteractableEnabled(item);
      const d = dist(p.x, p.y, item.x, item.y);
      const radius = item.radius ?? 90;
      if (d <= radius) {
        // Prefer enabled items, then nearest.
        const score = d + (enabled ? 0 : 1000);
        if (score < bestScore) {
          bestScore = score;
          best = item;
        }
      }
      if (item.markerSprite) {
        const bob = Math.sin(this.time * 2.6 + item.bobPhase) * 4;
        item.markerSprite.position.set(item.x, item.y + 26 + bob, 9);
        const scanActive = p.scanUntil > 0 && this.time < p.scanUntil;
        const baseSize = item.markerSize ?? 36;
        const scale = (scanActive ? 1.18 : 1) + Math.sin(this.time * 3.2 + item.bobPhase) * 0.04;
        item.markerSprite.scale.set(baseSize * scale, baseSize * scale, 1);
        item.markerSprite.renderOrder = 2620;
        const mat = item.markerSprite.material as THREE.SpriteMaterial;
        mat.opacity = enabled ? 1 : 0.5;
        mat.rotation = 0;
      }
    }
    this.nearInteractable = best;
    void dt;
  }

  private isInteractableEnabled(item: Interactable): boolean {
    try {
      return item.enabledFn();
    } catch {
      return true;
    }
  }

  private updateNearInteractable(): void {
    const p = this.player;
    let best: Interactable | null = null;
    let bestScore = Infinity;
    for (const item of this.interactables) {
      const enabled = this.isInteractableEnabled(item);
      const d = dist(p.x, p.y, item.x, item.y);
      if (d <= (item.radius ?? 90)) {
        const score = d + (enabled ? 0 : 1000);
        if (score < bestScore) {
          bestScore = score;
          best = item;
        }
      }
    }
    this.nearInteractable = best;
  }

  private doInteract(): void {
    const item = this.nearInteractable;
    if (!item) return;
    this.triggerInteractable(item);
  }

  private triggerInteractable(item: Interactable): boolean {
    if (this.isInteractableEnabled(item)) {
      try {
        item.onInteract();
      } catch (err) {
        console.warn('[GameSession] interact failed', err);
      }
      this.updateHudNow();
      return true;
    }
    if (item.onDisabled) {
      try {
        item.onDisabled();
      } catch {
        /* ignore */
      }
    } else if (item.disabledPrompt) {
      this.ui.showToast(item.disabledPrompt, 'info');
    }
    return false;
  }

  private closeInteractablePrompt(item: Interactable): void {
    if (this.nearInteractable === item) this.nearInteractable = null;
  }

  /* ------------------------------------------------------------------ */
  /* FX                                                                  */
  /* ------------------------------------------------------------------ */

  spawnSpark(x: number, y: number, color: number, count = 6): void {
    for (let i = 0; i < count; i += 1) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.art.fx.glow.texture,
          color,
          transparent: true,
          opacity: 0.9,
          depthTest: false,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        }),
      );
      const size = 12 + Math.random() * 16;
      sprite.scale.set(size, size, 1);
      sprite.position.set(x, y, 15);
      sprite.renderOrder = 2470;
      this.renderer.addToScene(sprite);
      const ang = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 180;
      this.sparks.push({
        sprite,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd + 40,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        gravity: 180,
      });
    }
  }

  spawnRing(x: number, y: number, color: number, size: number, dur: number): void {
    const geo = new THREE.RingGeometry(0.82, 1, 40);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + 4, 11);
    mesh.renderOrder = 2320;
    this.renderer.addToScene(mesh);
    this.rings.push({ mesh, t: 0, dur, from: size * 0.25, to: size });
  }

  private updateFx(dt: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const s = this.sparks[i];
      s.life -= dt;
      s.vy -= s.gravity * dt;
      s.vx *= 1 - Math.min(1, dt * 2.4);
      s.sprite.position.x += s.vx * dt;
      s.sprite.position.y += s.vy * dt;
      s.sprite.material.opacity = Math.max(0, Math.min(0.95, s.life / s.maxLife));
      if (s.life <= 0) {
        this.renderer.removeFromScene(s.sprite);
        s.sprite.material.dispose();
        this.sparks.splice(i, 1);
      }
    }
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i];
      r.t += dt;
      const f = Math.min(1, r.t / r.dur);
      const size = r.from + (r.to - r.from) * Math.sqrt(f);
      r.mesh.scale.setScalar(size);
      r.mesh.material.opacity = 0.85 * (1 - f) ** 1.5;
      if (f >= 1) {
        this.renderer.removeFromScene(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
      }
    }
    for (let i = this.arcs.length - 1; i >= 0; i -= 1) {
      const a = this.arcs[i];
      a.t += dt;
      const f = Math.min(1, a.t / a.dur);
      a.mesh.scale.setScalar(0.85 + f * 0.22);
      a.mesh.material.opacity = 0.9 * (1 - f) ** 1.4;
      if (f >= 1) {
        this.renderer.removeFromScene(a.mesh);
        a.mesh.geometry.dispose();
        a.mesh.material.dispose();
        this.arcs.splice(i, 1);
      }
    }
    // Scan aura following enemies.
    if (this.scanAuras.length > 0) {
      for (const aura of this.scanAuras) {
        const e = this.enemies.find((en) => en.id === aura.userData.follow);
        if (e && e.alive) {
          aura.position.x = e.x;
          aura.position.y = e.y + 12;
          aura.material.opacity = 0.32 + Math.sin(this.time * 6 + e.id) * 0.12;
          aura.visible = true;
        } else {
          aura.visible = false;
        }
      }
    }
    // Waypoint marker bob.
    if (this.waypointMarker && this.waypoint) {
      this.waypointMarker.position.y = this.waypoint.y + 28 + Math.sin(this.time * 3) * 4;
    }
    // Medkit glow positions handled in updateMedkits only during playing; okay.
  }

  private finalizePlayerVisual(dt: number): void {
    const p = this.player;
    if (!this.playerView) return;
    const frames = this.playerFrames;
    let frame: LoadedSprite = frames.idle;
    if (p.attackAnim > 0) frame = frames.attack ?? frames.idle;
    else if (p.moving && p.dodgeTime <= 0) frame = frames.move ?? frames.idle;
    if (this.playerView.sprite !== frame) this.playerView.setFrame(frame);
    this.playerView.setFlip(p.facing < 0);
    const bob = p.dodgeTime > 0 ? 0 : p.moving ? Math.abs(Math.sin(this.time * 11)) * 3 : Math.sin(this.time * 2.4) * 1.2;
    this.playerView.setPosition(p.x, p.y + bob);
    this.playerView.setRenderOrder(this.renderer.depthForY(p.y, 22));
    // Hidden / invulnerability / hurt tint.
    let alpha = 1;
    if (p.hidden) alpha = 0.58;
    if (p.dead) alpha = 0.5;
    if (p.iframes > 0 && p.dodgeTime <= 0 && p.hurtFlash <= 0 && !p.hidden) {
      alpha *= 0.78 + Math.sin(this.time * 28) * 0.12;
    }
    this.playerView.setAlpha(alpha);
    if (p.hurtFlash > 0) this.playerView.setColor(0xffb0a0);
    else if (p.poisonTime > 0) this.playerView.setColor(0xc9edb0);
    else this.playerView.setColor(0xffffff);
    if (p.attackAnim > 0) {
      const f = p.attackAnim / 0.22;
      this.playerView.setScaleMul(1 + 0.08 * Math.sin(f * Math.PI), 1 - 0.04 * Math.sin(f * Math.PI));
    } else if (p.dodgeTime > 0) {
      this.playerView.setScaleMul(1.12, 0.92);
    } else {
      this.playerView.setScaleMul(1, 1);
    }
    this.playerShadow.setPosition(p.x, p.y - 4);
    this.playerShadow.setAlpha(p.hidden ? 0.3 : 0.62);
    void dt;
  }

  /* ------------------------------------------------------------------ */
  /* HUD                                                                 */
  /* ------------------------------------------------------------------ */

  private buildHud(): HudState {
    const p = this.player;
    const kit = CHARACTER_KITS[this.character];
    const chapterCopy = CHAPTER_COPY[this.chapterId];
    const charCopy = CHARACTER_COPY[this.character];
    const nodeIdx = this.chapterId - 1;
    const nodeCopy = PERSONAL_NODES[this.character]?.[nodeIdx];
    const nodeDone = Boolean(this.run.personalNodes[nodeIdx]);
    let waypoint: HudState['waypoint'] = null;
    if (this.waypoint) {
      const dx = this.waypoint.x - p.x;
      const dy = this.waypoint.y - p.y;
      const angle = Math.atan2(dx, dy);
      const offscreen = !this.renderer.isInView(this.waypoint.x, this.waypoint.y, 40);
      waypoint = { angle, offscreen, distance: Math.round(Math.hypot(dx, dy) / 40) };
    }
    let interactPrompt: string | null = null;
    if (this.nearInteractable) {
      const enabled = this.isInteractableEnabled(this.nearInteractable);
      interactPrompt = enabled
        ? this.nearInteractable.prompt
        : this.nearInteractable.disabledPrompt ?? this.nearInteractable.prompt;
    }
    return {
      character: this.character,
      chapter: this.chapterId,
      chapterTitle: chapterCopy.title,
      hp: Math.max(0, Math.round(p.hp)),
      maxHp: p.maxHp,
      skillName: charCopy.skillName,
      skillCooldown: Math.max(0, p.skillCooldown),
      skillMaxCooldown: kit.skill.cooldown,
      dodgeCooldown: Math.max(0, p.dodgeCooldown),
      objective: this.objective || this.currentPhase?.objective || '',
      objectiveDetail: this.objectiveDetail,
      personalTitle: nodeCopy?.title,
      personalHint: nodeCopy?.hint,
      personalDone: nodeDone,
      waypoint,
      interactPrompt,
      hidden: p.hidden,
      danger: this.danger,
      radio: this.radioLine,
      archiveCount: this.run.archives.length,
      archiveTotal: ARCHIVE_TOTAL,
    };
  }

  private updateHudNow(): void {
    if (this.disposed) return;
    try {
      this.ui.updateHud(this.buildHud());
    } catch (err) {
      // UI errors should never break the simulation.
      console.warn('[GameSession] HUD update failed', err);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Cleanup helpers                                                     */
  /* ------------------------------------------------------------------ */

  private clearTransient(): void {
    for (const e of this.enemies) this.removeEnemy(e);
    this.enemies = [];
    for (const n of this.npcs) this.removeNpc(n);
    this.npcs = [];
    for (let i = this.interactables.length - 1; i >= 0; i -= 1) {
      const item = this.interactables[i];
      if (!item.persistent) {
        this.interactables.splice(i, 1);
        this.disposeInteractable(item);
      }
    }
    this.nearInteractable = null;
    for (const pr of this.projectiles) {
      this.renderer.removeFromScene(pr.sprite);
      (pr.sprite.material as THREE.SpriteMaterial).dispose();
    }
    this.projectiles = [];
    for (const trap of [...this.traps]) this.removeTrap(trap);
    this.traps = [];
    for (const decoy of [...this.decoys]) this.removeDecoy(decoy);
    this.decoys = [];
    for (const s of this.sparks) {
      this.renderer.removeFromScene(s.sprite);
      s.sprite.material.dispose();
    }
    this.sparks = [];
    for (const r of this.rings) {
      this.renderer.removeFromScene(r.mesh);
      r.mesh.geometry.dispose();
      r.mesh.material.dispose();
    }
    this.rings = [];
    for (const a of this.arcs) {
      this.renderer.removeFromScene(a.mesh);
      a.mesh.geometry.dispose();
      a.mesh.material.dispose();
    }
    this.arcs = [];
    this.removeScanTrail();
    this.radioQueue = [];
    this.radioLine = null;
    this.pendingPhase = null;
    this.pendingFinish = null;
    this.camOverride = null;
    this.hasCustomZoom = false;
    this.renderer.setZoom(600);
    this.clearAllEffectsForDebug();
  }

  private clearAllEffectsForDebug(): void {
    // no-op hook kept for clarity; transient FX are cleared above.
  }

  /* ------------------------------------------------------------------ */
  /* Debug API (exposed to QA through main's window.__JP_DEBUG__)        */
  /* ------------------------------------------------------------------ */

  debugListInteractables() {
    return this.interactables.map((i) => ({
      id: i.id,
      prompt: i.prompt,
      x: i.x,
      y: i.y,
      enabled: this.isInteractableEnabled(i),
      kind: i.kind ?? 'main',
      persistent: Boolean(i.persistent),
    }));
  }

  debugUseInteractable(id: string): boolean {
    if (this.busy || this.mode === 'dead' || this.mode === 'done') return false;
    const item = this.interactables.find((i) => i.id === id);
    if (!item) return false;
    return this.triggerInteractable(item);
  }

  debugAdvancePhase(): void {
    if (this.busy || this.finishing || this.disposed) return;
    this.pendingPhase = this.phaseIndex + 1;
    this.mode = 'cutscene';
    this.syncInput();
  }

  debugFinishChapterNow(skipOutro = true): void {
    if (this.busy || this.finishing || this.disposed) return;
    this.pendingFinish = { skipOutro };
    this.mode = 'cutscene';
    this.syncInput();
  }

  debugCompleteNode(index: number): boolean {
    return this.completePersonalNode(index);
  }

  debugTeleport(x: number, y: number): void {
    const pos = resolveCircle(x, y, 24, this.map.obstacles, this.bounds);
    this.player.x = pos.x;
    this.player.y = pos.y;
    this.playerView.setPosition(pos.x, pos.y);
    this.playerShadow.setPosition(pos.x, pos.y - 4);
    this.renderer.snapCamera(pos.x, pos.y);
    this.updateHudNow();
  }

  debugSetHp(hp: number): void {
    this.player.hp = clamp(hp, 0, this.player.maxHp);
    if (this.player.hp > 0 && this.mode === 'dead') this.player.dead = false;
    this.updateHudNow();
  }

  debugSetGodMode(enabled: boolean): void {
    this.debugGod = enabled;
  }

  debugKillPlayer(): void {
    if (this.mode !== 'playing') return;
    this.player.godMode = false;
    this.damagePlayer(9999, { ignoreIframes: true, source: 'debug' });
  }

  debugDamagePlayer(amount: number): void {
    this.player.iframes = 0;
    this.damagePlayer(amount, { ignoreIframes: true, source: 'debug' });
  }

  debugSetNodes(nodes: boolean[]): void {
    for (let i = 0; i < 3; i += 1) this.run.personalNodes[i] = Boolean(nodes[i]);
    this.saveProgress();
    this.updateHudNow();
  }

  debugSetArchives(ids: string[]): void {
    this.run.archives = [...new Set(ids)];
    for (const id of ids) this.removeInteractable(`archive-${id}`);
    this.saveProgress();
    this.updateHudNow();
  }

  debugState() {
    return {
      mode: this.mode,
      paused: this.paused,
      busy: this.busy,
      finishing: this.finishing,
      character: this.character,
      chapter: this.chapterId,
      phaseIndex: this.phaseIndex,
      phaseId: this.currentPhaseId,
      phaseLabel: this.currentPhase?.label ?? '',
      hp: Math.round(this.player?.hp ?? 0),
      maxHp: this.player?.maxHp ?? 0,
      x: this.player?.x ?? 0,
      y: this.player?.y ?? 0,
      hidden: this.player?.hidden ?? false,
      poisoned: (this.player?.poisonTime ?? 0) > 0,
      run: {
        ...this.run,
        archives: [...this.run.archives],
        personalNodes: [...this.run.personalNodes] as [boolean, boolean, boolean],
      },
      enemies: this.enemies.map((e) => ({
        id: e.id,
        kind: e.kind,
        ai: e.ai,
        alive: e.alive,
        state: e.state,
        hp: Math.round(e.hp),
        x: Math.round(e.x),
        y: Math.round(e.y),
        trapped: e.state === 'trapped',
      })),
      npcs: this.npcs.map((n) => ({ kind: n.kind, x: Math.round(n.x), y: Math.round(n.y) })),
      interactables: this.debugListInteractables(),
      objective: this.objective,
      waypoint: this.waypoint ? { x: this.waypoint.x, y: this.waypoint.y } : null,
      flags: { ...this.flags },
      sceneObjects: this.renderer.scene.children.length,
    };
  }

  debugGetObjectiveTarget(): Vec2 | null {
    return this.waypoint ? { ...this.waypoint } : null;
  }

  debugSetInteractableEnabled(id: string, enabled: boolean): void {
    this.updateInteractable(id, { enabled: () => enabled });
  }
}
