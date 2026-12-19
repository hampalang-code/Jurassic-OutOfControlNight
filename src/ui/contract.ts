/**
 * Contract between the game app (lead) and the DOM UI (ui teammate).
 *
 * Layout in index.html:
 *   #game-root  — Three.js canvas is mounted here by the engine
 *   #ui-root    — createGameUI() mounts all screens, HUD and touch controls here
 *
 * The UI owns every DOM element except the WebGL canvas. It imports
 * SCREEN_ART from src/art/screens.ts and narrative copy from src/content.
 */
import type {
  ArchiveDef,
  ChapterId,
  EndingDef,
  EndingTier,
  EndingUnlockState,
  CharacterId,
  RadioLine,
} from '../game/types';

export interface SlotInfo {
  exists: boolean;
  chapter?: ChapterId;
  checkpointLabel?: string;
  archivesCount?: number;
  personalNodes?: boolean[];
  endings: EndingUnlockState;
  updatedAt?: number;
}

export interface TitleData {
  hasContinue: boolean;
  lastCharacter?: CharacterId;
  muted: boolean;
  volume: number;
  /** Voice-over switch (persisted in meta.voice; default true). */
  voiceEnabled: boolean;
}

export interface SelectData {
  slots: Record<CharacterId, SlotInfo>;
  lastCharacter?: CharacterId;
  /** 'continue' highlights saved slots; 'new' focuses fresh runs. */
  mode: 'new' | 'continue';
  muted: boolean;
  volume: number;
}

export interface ChapterCardData {
  kind: 'prologue' | 'chapter';
  chapter?: ChapterId;
  title: string;
  enTitle?: string;
  tagline?: string;
  location?: string;
  body?: string[];
  /** Optional override; otherwise UI uses SCREEN_ART.chapterArt. */
  artUrl?: string;
  continueLabel?: string;
}

export interface DialogueData {
  lines: RadioLine[];
  variant?: 'radio' | 'cutscene';
  allowSkip?: boolean;
  /** If set, auto-advances after this many ms once a line is fully revealed. */
  autoAdvanceMs?: number;
  /**
   * Optional per-line auto-advance delay (ms after the line is fully revealed).
   * Takes precedence over autoAdvanceMs; 0/undefined for a line = manual advance
   * for that line. Used to follow the duration of a voice clip.
   */
  lineAutoAdvanceMs?: number[];
  /** Called whenever a line becomes active (for per-line voice playback). */
  onLineShow?: (index: number, line: RadioLine) => void;
}

export interface HudState {
  character: CharacterId;
  chapter: ChapterId;
  chapterTitle: string;
  hp: number;
  maxHp: number;
  skillName: string;
  /** Seconds remaining; 0 means ready. */
  skillCooldown: number;
  skillMaxCooldown: number;
  /** Seconds remaining; 0 means ready. */
  dodgeCooldown: number;
  objective: string;
  objectiveDetail?: string;
  personalTitle?: string;
  personalHint?: string;
  personalDone?: boolean;
  /** Angle in radians: 0 points up, positive clockwise. */
  waypoint?: { angle: number; offscreen: boolean; distance: number } | null;
  interactPrompt?: string | null;
  hidden?: boolean;
  /** 0 = unseen, 1 = being chased. */
  danger?: number;
  radio?: RadioLine | null;
  archiveCount?: number;
  archiveTotal?: number;
  muted?: boolean;
}

export interface PauseData {
  character: CharacterId;
  chapter: ChapterId;
  archives: string[];
  archiveDefs: ArchiveDef[];
  personalNodes: boolean[];
  personalTitles: string[];
  locked?: boolean;
  muted: boolean;
  volume: number;
  voiceEnabled: boolean;
}

export interface EndingData {
  character: CharacterId;
  tier: EndingTier;
  ending: EndingDef;
  personalNodes: boolean[];
  personalTitles: string[];
  archives: string[];
  archiveDefs: ArchiveDef[];
  totalArchives: number;
  timeMs: number;
  deaths: number;
  isNewUnlock: boolean;
  unlocks: EndingUnlockState;
  voiceEnabled: boolean;
}

export interface UIHooks {
  onStartNew(character: CharacterId): void;
  onContinue(character: CharacterId): void;
  onReplay(character: CharacterId): void;
  onOpenSelect(mode: 'new' | 'continue'): void;
  onBackToTitle(): void;
  onPause(): void;
  onResume(): void;
  onRestartChapter(): void;
  onQuitToTitle(): void;
  onVolumeChange(volume: number): void;
  onMuteChange(muted: boolean): void;
  /** Toggle narration voice-over (persisted in meta.voice). */
  onVoiceToggle?(enabled: boolean): void;
  /** Request voice playback for the current ending or archive (`key` = archive id). */
  onVoicePlay?(scope: 'ending' | 'archive', key?: string): void;
  /** Stop the current narration/voice playback. */
  onVoiceStop?(): void;
  onUiSound?(name: 'click' | 'back' | 'confirm'): void;
  onOrientationBlocked?(blocked: boolean): void;
}

export interface GameUI {
  showLoading(text?: string): void;
  showFatal(message: string): void;
  showTitle(data: TitleData): void;
  showSelect(data: SelectData): void;
  /** Resolves when the player continues/skips the card. */
  showChapterCard(data: ChapterCardData): Promise<void>;
  /** Resolves when all lines are consumed or skipped. */
  showDialogue(data: DialogueData): Promise<void>;
  showGame(hud: HudState): void;
  updateHud(hud: HudState): void;
  showPause(data: PauseData): void;
  hidePause(): void;
  showToast(text: string, kind?: 'info' | 'success' | 'danger'): void;
  showEnding(data: EndingData): void;
  /** Reflect actual voice playback state (auto-play/end/stop) on UI controls. */
  setVoicePlaying?(playing: boolean, key?: string | null): void;
  hideAll(): void;
  destroy(): void;
}

export function createGameUI(_root: HTMLElement, _hooks: UIHooks): GameUI {
  throw new Error('UI placeholder not implemented');
}
