/**
 * v2.0 UI contract between the App/engine (lead) and the realistic UI implementation (ui teammate).
 * All screens are DOM overlays over the Three.js canvas. No external fonts/images/URLs.
 * The UI owns keyboard/mouse/touch interaction while a modal is open, and touch controls during play.
 * The App owns game logic, voice/audio playback and art; it calls these methods and implements hooks.
 */
import type {
  AmmoId, ChapterId, CharacterId, ConsumableId, Difficulty, DinoSpecies, EndingTier,
  MaterialId, NpcId, RegionId, Settings, TimePhase, UpgradeId, WeaponId,
} from '../game/types';

export type UIModal = 'none' | 'title' | 'select' | 'prologue' | 'chapter' | 'dialogue' | 'pause' | 'base' | 'archive' | 'ending' | 'gameover';
export type TouchAction = 'fire' | 'reload' | 'switch' | 'dodge' | 'interact' | 'skill' | 'flashlight' | 'medkit' | 'pause';

export interface SettingsPatch extends Partial<Settings> {}

export interface HelpModel {
  controls: Array<{ keys: string; action: string }>;
  touchControls: Array<{ action: string; hint: string }>;
  tips: string[];
  sections: Array<{ title: string; body: string[] }>;
}

export interface TitleModel {
  title: string;
  enTitle: string;
  tagline: string;
  contentWarning: string;
  fanDisclaimer: string;
  aiVoiceNotice: string;
  credits: Array<{ role: string; text: string }>;
  settings: Settings;
  canContinue: boolean;
  lastCharacterName?: string;
  version: string;
  help: HelpModel;
}

export interface SelectCharacterModel {
  id: CharacterId;
  name: string;
  enName: string;
  role: string;
  tagline: string;
  bio: string;
  quote: string;
  skillName: string;
  skillDesc: string;
  passiveName: string;
  passiveDesc: string;
  startingLoadout: string[];
  portraitUrl: string;
  hasSave: boolean;
  saveSummary?: string;
  saveDifficulty?: Difficulty;
}

export interface SelectModel {
  mode: 'new' | 'continue';
  characters: SelectCharacterModel[];
  difficulty: Difficulty;
  settings: Settings;
  lastCharacter?: CharacterId;
  lastDifficulty?: Difficulty;
  help: HelpModel;
}

export interface PrologueModel {
  title: string;
  enTitle: string;
  body: string[];
  artUrl: string;
  voiceEnabled: boolean;
}

export interface ChapterCardModel {
  chapter: ChapterId;
  label: string;
  title: string;
  enTitle: string;
  tagline: string;
  artUrl: string;
  voiceEnabled: boolean;
}

export interface DialogueLine {
  speaker: string;
  text: string;
  portraitUrl?: string;
  radio?: boolean;
}

export interface DialogueChoiceOption {
  id: string;
  label: string;
}

export interface DialogueChoice {
  prompt?: string;
  options: DialogueChoiceOption[];
}

export interface DialogueData {
  variant: 'cutscene' | 'npc';
  lines: DialogueLine[];
  /** Per-line absolute auto-advance target in ms from the start of the line; 0/undefined = manual. */
  autoAdvanceAtMs?: number[];
  allowSkip?: boolean;
  choices?: DialogueChoice;
  /** Called by the UI when a line starts showing (App plays that line's voice). */
  onLineShow?: (index: number) => void;
}

export interface DialogueResult {
  skipped: boolean;
  choiceId: string | null;
}

export interface HudWeapon {
  slot: 'primary1' | 'primary2' | 'tool';
  id: WeaponId;
  name: string;
  icon: string;
  mag: number;
  magSize: number;
  reserve: number;
  reloading: boolean;
  isTool: boolean;
}

export interface HudMarker {
  kind: 'objective' | 'safehouse' | 'quest' | 'cache' | 'nest' | 'npc' | 'trex' | 'exit';
  /** Radians relative to screen-up (-π..π, 0 = up). */
  angle: number;
  distance: number;
  label?: string;
}

export interface HudModel {
  character: CharacterId;
  difficulty: Difficulty;
  chapter: ChapterId;
  regionTitle: string;
  time: { phase: TimePhase; label: string; clock: string };
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  syringes: number;
  syringeCap: number;
  medkits: number;
  batteries: number;
  decoys: number;
  traps: number;
  weapon: HudWeapon;
  otherWeapons: Array<{ slot: 'primary1' | 'primary2' | 'tool'; id: WeaponId; name: string; icon: string; active: boolean }>;
  skill: { name: string; icon: string; cooldown: number; cooldownMax: number; ready: boolean };
  flashlight: { on: boolean; battery: number };
  objective?: { title: string; detail: string; index: number; total: number; distance: number };
  trackedQuest?: { title: string; stepText: string; distance?: number } | null;
  radio?: { speaker: string; text: string } | null;
  prompt?: { text: string; key?: string } | null;
  danger?: { level: number; chasing: boolean; label?: string; direction?: number } | null;
  /** Boss health bar (T-Rex) when active/chasing. */
  boss?: { name: string; hp: number; maxHp: number; enraged?: boolean } | null;
  markers: HudMarker[];
  safehouse: { inRange: boolean; name?: string; inSafehouse: boolean };
  hidden: boolean;
  aiming: boolean;
  hurtFlash: number;
  eventBanner?: { title: string; detail?: string; kind?: string } | null;
  touch: boolean;
  aimAssist: boolean;
  location?: string;
  controlsHint?: string | null;
}

export type ToastKind = 'info' | 'success' | 'warn' | 'danger' | 'pickup' | 'quest';

export interface ToastOptions {
  kind?: ToastKind;
  title?: string;
  durationMs?: number;
}

export interface MapMarkerModel {
  x: number;
  y: number;
  kind: 'player' | 'objective' | 'safehouse' | 'quest' | 'cache' | 'nest' | 'npc' | 'trex' | 'exit';
  label?: string;
  discovered?: boolean;
}

export interface MapModel {
  regionId: RegionId;
  title: string;
  width: number;
  height: number;
  player: { x: number; y: number; facing: number };
  markers: MapMarkerModel[];
  /** Fog-of-war bitmap: cols*rows bits, hex string, row-major, 1 = explored. */
  explored: { cell: number; cols: number; rows: number; bits: string };
}

export interface QuestStepModel {
  text: string;
  done: boolean;
  current: boolean;
}

export interface QuestLogItem {
  id: string;
  title: string;
  giverName?: string;
  summary: string;
  steps: QuestStepModel[];
  tracked: boolean;
  failed?: boolean;
  missed?: boolean;
}

export interface InventoryModel {
  weapons: Array<{ slot: 'primary1' | 'primary2' | 'tool'; name: string; detail: string; icon: string; equipped: boolean }>;
  ammo: Array<{ name: string; count: number; icon: string }>;
  consumables: Array<{ id: string; name: string; count: number; desc: string; icon: string }>;
  materials: Array<{ id: MaterialId; name: string; count: number; desc: string; icon: string }>;
  syringes: { current: number; cap: number };
}

export interface ArchiveListEntry {
  id: string;
  title: string;
  chapter: ChapterId;
  source: string;
}

export interface CodexLogEntry {
  id: string;
  title: string;
  chapter: ChapterId;
  body: string[];
}

export interface CodexEndingEntry {
  key: string;
  title: string;
  character: string;
  tier: EndingTier;
  unlocked: boolean;
}

export interface CodexModel {
  archives: ArchiveListEntry[];
  logs: CodexLogEntry[];
  endings: CodexEndingEntry[];
  npcs: Array<{ id: NpcId; name: string; role: string; status: string; note?: string }>;
}

export interface PauseModel {
  character: CharacterId;
  characterName: string;
  difficulty: Difficulty;
  chapter: ChapterId;
  regionTitle: string;
  settings: Settings;
  saveInfo: { checkpoint: string; savedAt: number; playTime: string };
  map: MapModel;
  objectives: { mainTitle: string; mainDetail: string; index: number; total: number };
  quests: { active: QuestLogItem[]; done: QuestLogItem[]; failed: QuestLogItem[]; missed: QuestLogItem[]; trackedId: string | null };
  codex: CodexModel;
  inventory: InventoryModel;
  help: HelpModel;
  meta: { endingCount: number; archiveCount: number };
}

export type UpgradePartId = 'part_barricade' | 'part_light';

export interface CostModel {
  materials: Partial<Record<MaterialId, number>>;
  parts?: Partial<Record<UpgradePartId, number>>;
}

export interface BaseUpgradeRow {
  id: UpgradeId;
  name: string;
  icon: string;
  desc: string;
  level: number;
  maxLevel: number;
  currentEffect?: string;
  next?: {
    cost: CostModel;
    effect: string;
    canAfford: boolean;
    reason?: string;
  };
}

export interface BaseRecipeRow {
  id: string;
  name: string;
  desc: string;
  icon: string;
  cost: Partial<Record<MaterialId, number>>;
  outputLabel: string;
  canCraft: boolean;
  reason?: string;
}

export interface BaseWaitOption {
  to: 'dusk' | 'dawn';
  label: string;
  available: boolean;
  reason?: string;
}

export interface BaseModel {
  safehouse: {
    id: string;
    name: string;
    chapter: ChapterId;
    regionTitle: string;
    npc?: { name: string; role: string; bonus: string } | null;
  };
  materials: Record<MaterialId, number>;
  counts: { medkits: number; batteries: number; decoys: number; traps: number; part_barricade: number; part_light: number };
  syringes: { current: number; cap: number };
  upgrades: BaseUpgradeRow[];
  recipes: BaseRecipeRow[];
  actions: {
    canRest: boolean;
    restEffect: string;
    canSave: boolean;
    canResupply: boolean;
    resupplyLabel: string;
    resupplyReason?: string;
    waitOptions: BaseWaitOption[];
    workbenchLevel: number;
  };
  note?: string;
}

export interface ArchiveModel {
  id: string;
  title: string;
  source: string;
  chapter: ChapterId;
  body: string[];
  voiceKey: string;
  voiceEnabled: boolean;
  hasNext: boolean;
}

export interface EndingStats {
  kills: number;
  trexKilled: boolean;
  npcsRescued: number;
  npcsTotal: number;
  sideQuestsDone: number;
  sideQuestsTotal: number;
  archives: number;
  archivesTotal: number;
  playTime: string;
  difficulty: Difficulty;
}

export interface EndingModel {
  character: CharacterId;
  characterName: string;
  tier: EndingTier;
  tierLabel: string;
  title: string;
  subtitle: string;
  quote: string;
  body: string[];
  epilogue: string[];
  artUrl: string;
  voiceKey: string;
  voiceEnabled: boolean;
  autoRead: boolean;
  stats: EndingStats;
}

export interface GameOverModel {
  character: CharacterId;
  characterName: string;
  difficulty: Difficulty;
  chapter: ChapterId;
  regionTitle: string;
  reason: string;
  message: string;
  stats: {
    playTime: string;
    kills: number;
    archives: number;
    sideQuestsDone: number;
    npcsRescued: number;
  };
  /** Whether the run slot was cleared (always true for a failed run). */
  slotCleared: boolean;
  canSelectOther: boolean;
}

export type BaseAction =
  | { type: 'close' }
  | { type: 'save' }
  | { type: 'rest' }
  | { type: 'wait'; to: 'dusk' | 'dawn' }
  | { type: 'resupply' }
  | { type: 'upgrade'; upgradeId: UpgradeId }
  | { type: 'craft'; recipeId: string };

export type EndingAction = 'replay' | 'select-other' | 'title';
export type GameOverAction = 'retry' | 'select-other' | 'title';
export type VoiceScope = 'ending' | 'archive';

export interface UIHooks {
  /* navigation */
  onShowSelect(mode: 'new' | 'continue'): void;
  onShowTitle(): void;
  onStartRun(character: CharacterId, difficulty: Difficulty, mode: 'new' | 'continue'): void;
  onSettingsChange(patch: SettingsPatch): void;
  /* pause / base */
  onPauseRequest(): void;
  onResume(): void;
  onQuitToTitle(): void;
  onTrackQuest(id: string | null): void;
  onOpenArchive(id: string): void;
  onCloseArchive(): void;
  onBaseAction(action: BaseAction): void;
  /* voice */
  onVoicePlay(scope: VoiceScope, key?: string): void;
  onVoiceStop(): void;
  /* endings / failure */
  onEndingAction(action: EndingAction): void;
  onGameOverAction(action: GameOverAction): void;
  /* gameplay touch */
  onTouchMove(x: number, y: number): void;
  onTouchAim(x: number, y: number, firing: boolean): void;
  onTouchSprint(active: boolean): void;
  onTouchAction(action: TouchAction): void;
}

export interface V2UI {
  setImages(images: Record<string, string>): void;
  setSettings(settings: Settings): void;
  getModal(): UIModal;

  showTitle(model: TitleModel): void;
  showSelect(model: SelectModel): void;
  /** Full-screen prologue with art + paragraphs; resolves on click/Space/Enter. App plays/stops voice. */
  showPrologue(model: PrologueModel): Promise<void>;
  hidePrologue(): void;
  /** Resolves when the player continues (click / Space / Enter); App stops chapter voice. */
  showChapterCard(model: ChapterCardModel): Promise<void>;
  hideChapterCard(): void;

  /** Show HUD + touch controls, hide all modal screens. */
  startGame(): void;
  /** Hide HUD + touch controls (when leaving gameplay). */
  stopGame(): void;
  /** Hot-path HUD update (called at most ~15 Hz + immediately on events). */
  setHud(model: HudModel): void;
  toast(message: string, opts?: ToastOptions): void;

  showDialogue(data: DialogueData): Promise<DialogueResult>;

  showPause(model: PauseModel): void;
  updatePause(model: PauseModel): void;
  hidePause(): void;

  showBase(model: BaseModel): void;
  updateBase(model: BaseModel): void;
  hideBase(): void;

  showArchive(model: ArchiveModel): void;
  hideArchive(): void;

  showEnding(model: EndingModel): void;
  showGameOver(model: GameOverModel): void;

  /** Reflect current voice playback (ending/archive read-aloud buttons); key optional. */
  setVoicePlaying(playing: boolean, key?: string | null): void;

  destroy(): void;
}

export type {
  AmmoId, ChapterId, CharacterId, ConsumableId, Difficulty, DinoSpecies, EndingTier,
  MaterialId, NpcId, RegionId, Settings, TimePhase, UpgradeId, WeaponId,
};
