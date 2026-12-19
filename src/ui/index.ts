/**
 * DOM UI entry point: mounts every screen, HUD, touch control and overlay on
 * top of the engine canvas and implements the `GameUI` contract.
 *
 * The public contract lives in ./contract.ts (owned by the lead).
 */
import './ui.css';
export * from './contract';

import { gameInput } from '../game/input';
import type {
  ChapterCardData,
  DialogueData,
  EndingData,
  GameUI,
  HudState,
  PauseData,
  SelectData,
  TitleData,
  UIHooks,
} from './contract';
import type { UiEnv } from './env';
import { clamp, isEditableTarget } from './dom';
import { ChapterCard } from './chapter';
import { DialogueOverlay } from './dialogue';
import { EndingScreen } from './ending';
import { HudView } from './hud';
import {
  FatalView,
  InfoModal,
  LoadingView,
  OrientationView,
  ToastView,
  type ToastKind,
} from './overlays';
import { PauseModal } from './pause';
import { SelectScreen } from './select';
import { TitleScreen } from './title';
import { TouchControls } from './touch';

type ScreenName = 'none' | 'loading' | 'fatal' | 'title' | 'select' | 'game' | 'ending';

const SCREEN_CLASSES = [
  'screen-none',
  'screen-loading',
  'screen-fatal',
  'screen-title',
  'screen-select',
  'screen-game',
  'screen-ending',
] as const;

const OVERLAY_CLASSES = [
  'overlay-pause',
  'overlay-dialogue',
  'overlay-chapter',
  'overlay-info',
  'overlay-orientation',
] as const;

class GameUiApp implements GameUI {
  private readonly root: HTMLElement;
  private readonly hooks: UIHooks;
  private readonly stage: HTMLDivElement;
  private readonly env: UiEnv;

  private readonly info: InfoModal;
  private readonly loading: LoadingView;
  private readonly fatal: FatalView;
  private readonly title: TitleScreen;
  private readonly select: SelectScreen;
  private readonly chapter: ChapterCard;
  private readonly hud: HudView;
  private readonly touch: TouchControls;
  private readonly dialogue: DialogueOverlay;
  private readonly pause: PauseModal;
  private readonly ending: EndingScreen;
  private readonly toast: ToastView;
  private readonly orientation: OrientationView;

  private screen: ScreenName = 'none';
  private touchMode = false;
  private muted = false;
  private volume = 0.7;
  private voicePlaying = false;
  private voiceKey: string | null = null;
  private pausePending = false;
  private pausePendingTimer = 0;
  private destroyed = false;
  private coarseMq: MediaQueryList | null = null;

  constructor(root: HTMLElement, hooks: UIHooks) {
    this.root = root;
    this.hooks = hooks;

    this.root.classList.add('ui-root');
    this.stage = document.createElement('div');
    this.stage.className = 'ui-stage';
    this.root.appendChild(this.stage);

    this.coarseMq = typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null;
    this.touchMode = this.computeTouchMode();

    this.env = {
      hooks,
      sound: (name) => {
        try {
          hooks.onUiSound?.(name);
        } catch {
          /* audio feedback must never break the menu */
        }
      },
      isTouch: () => this.touchMode,
      getMuted: () => this.muted,
      setMuted: (muted) => {
        this.muted = !!muted;
        this.syncMetaAttrs();
      },
      getVolume: () => this.volume,
      setVolume: (volume) => {
        this.volume = clamp(Number(volume), 0, 1);
        this.syncMetaAttrs();
      },
      openHelp: (trigger) => {
        this.info.open('help', trigger ?? null);
      },
      requestPause: () => this.requestPause(),
    };

    this.info = new InfoModal(this.stage, this.env, () => this.syncRoot());
    this.loading = new LoadingView(this.stage);
    this.fatal = new FatalView(this.stage);
    this.title = new TitleScreen(this.stage, this.env, this.info);
    this.select = new SelectScreen(this.stage, this.env);
    this.chapter = new ChapterCard(this.stage, this.env);
    this.hud = new HudView(this.stage, this.env);
    this.touch = new TouchControls(this.stage, this.env);
    this.dialogue = new DialogueOverlay(this.stage, this.env);
    this.pause = new PauseModal(this.stage, this.env, () => this.hidePause());
    this.ending = new EndingScreen(this.stage, this.env);
    this.toast = new ToastView(this.stage);
    this.orientation = new OrientationView(this.stage, this.env, (blocked) => this.onOrientationChange(blocked));

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('resize', this.onResize, { passive: true });
    if (this.coarseMq) {
      if (typeof this.coarseMq.addEventListener === 'function') this.coarseMq.addEventListener('change', this.onMediaChange);
      else if (typeof this.coarseMq.addListener === 'function') this.coarseMq.addListener(this.onMediaChange);
    }

    this.syncMetaAttrs();
    this.syncRoot();
  }

  /* ==================================================================== */
  /* GameUI implementation                                                */
  /* ==================================================================== */

  showLoading(text?: string): void {
    if (this.destroyed) return;
    this.closeOverlaysForSystemScreen();
    this.hidePrimaryScreens();
    this.hud.hide();
    this.resetVoiceState();
    this.screen = 'loading';
    this.loading.show(text);
    this.syncRoot();
  }

  showFatal(message: string): void {
    if (this.destroyed) return;
    this.closeOverlaysForSystemScreen();
    this.hidePrimaryScreens();
    this.hud.hide();
    this.resetVoiceState();
    this.screen = 'fatal';
    this.loading.hide();
    this.fatal.show(message);
    this.syncRoot();
  }

  showTitle(data: TitleData): void {
    if (this.destroyed) return;
    this.closeOverlaysForSystemScreen();
    this.loading.hide();
    this.fatal.hide();
    this.ending.hide();
    this.select.hide();
    this.hud.hide();
    this.resetVoiceState();
    this.screen = 'title';
    this.title.show(data);
    this.syncRoot();
  }

  showSelect(data: SelectData): void {
    if (this.destroyed) return;
    this.closeOverlaysForSystemScreen();
    this.loading.hide();
    this.fatal.hide();
    this.ending.hide();
    this.title.hide();
    this.hud.hide();
    this.resetVoiceState();
    this.screen = 'select';
    this.select.show(data);
    this.syncRoot();
  }

  showChapterCard(data: ChapterCardData): Promise<void> {
    if (this.destroyed) return Promise.resolve();
    // Mutually exclusive with title / select / ending; the card may sit on top
    // of the HUD (showGame before or after this call).
    this.loading.hide();
    this.fatal.hide();
    this.title.hide();
    this.select.hide();
    this.ending.hide();
    this.closePauseForOverlay();
    if (this.info.isOpen()) this.info.close(true);
    this.dialogue.forceResolve();
    this.resetVoiceState();
    const wasGame = this.screen === 'game';
    if (!wasGame) {
      this.hud.hide();
      this.screen = 'none';
    }
    const promise = this.chapter.show(data);
    this.syncRoot();
    return promise.finally(() => {
      if (this.destroyed) return;
      this.syncRoot();
    });
  }

  showDialogue(data: DialogueData): Promise<void> {
    if (this.destroyed) return Promise.resolve();
    if (this.info.isOpen()) this.info.close(true);
    this.closePauseForOverlay();
    this.root.dataset.dialogueVariant = data.variant === 'cutscene' ? 'cutscene' : 'radio';
    const promise = this.dialogue.show(data);
    this.syncRoot();
    return promise.finally(() => {
      if (this.destroyed) return;
      this.syncRoot();
    });
  }

  showGame(hud: HudState): void {
    if (this.destroyed) return;
    this.loading.hide();
    this.fatal.hide();
    this.title.hide();
    this.select.hide();
    this.ending.hide();
    if (this.info.isOpen()) this.info.close(true);
    if (this.pause.isOpen()) this.hidePause();
    if (this.dialogue.isOpen()) this.dialogue.forceResolve();
    this.resetVoiceState();
    this.screen = 'game';
    this.hud.show(hud);
    this.touch.update(hud);
    this.syncRoot();
  }

  updateHud(hud: HudState): void {
    if (this.destroyed || this.screen !== 'game') return;
    this.hud.update(hud);
    this.touch.update(hud);
  }

  showPause(data: PauseData): void {
    if (this.destroyed) return;
    this.clearPausePending();
    if (this.info.isOpen()) this.info.close(true);
    // main stops any playing voice before opening pause; start from a clean slate.
    this.resetVoiceState();
    this.pause.show(data);
    this.pause.setVoicePlaying(false, null);
    this.syncRoot();
  }

  hidePause(): void {
    if (this.destroyed) return;
    this.clearPausePending();
    this.pause.hide();
    this.resetVoiceState();
    this.syncRoot();
  }

  showToast(text: string, kind: ToastKind = 'info'): void {
    if (this.destroyed) return;
    this.toast.show(text, kind);
  }

  showEnding(data: EndingData): void {
    if (this.destroyed) return;
    this.chapter.forceResolve();
    this.dialogue.forceResolve();
    this.closePauseForOverlay();
    if (this.info.isOpen()) this.info.close(true);
    this.loading.hide();
    this.fatal.hide();
    this.title.hide();
    this.select.hide();
    this.hud.hide();
    // Ending auto-play may start before or after showEnding(); keep an ending
    // voice state if it already started, otherwise start clean.
    const expectedKey = `ending:${data.character}:${data.tier}`;
    if (!(this.voicePlaying && this.voiceKey === expectedKey)) this.resetVoiceState();
    this.screen = 'ending';
    this.ending.show(data);
    this.ending.setVoicePlaying(this.voicePlaying, this.voiceKey);
    this.syncRoot();
  }

  hideAll(): void {
    if (this.destroyed) return;
    this.chapter.forceResolve();
    this.dialogue.forceResolve();
    this.closePauseForOverlay();
    if (this.info.isOpen()) this.info.close(true);
    this.clearPausePending();
    this.title.hide();
    this.select.hide();
    this.ending.hide();
    this.loading.hide();
    this.fatal.hide();
    this.hud.hide();
    this.toast.clear();
    this.resetVoiceState();
    this.screen = 'none';
    this.syncRoot();
  }

  /** Reflect actual voice playback state reported by the audio engine. */
  setVoicePlaying(playing: boolean, key?: string | null): void {
    if (this.destroyed) return;
    this.voicePlaying = !!playing;
    this.voiceKey = key ?? null;
    this.pause.setVoicePlaying(this.voicePlaying, this.voiceKey);
    this.ending.setVoicePlaying(this.voicePlaying, this.voiceKey);
  }

  private resetVoiceState(): void {
    this.voicePlaying = false;
    this.voiceKey = null;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.clearPausePending();
    if (this.voicePlaying) {
      try {
        this.hooks.onVoiceStop?.();
      } catch {
        /* ignore */
      }
    }
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('resize', this.onResize);
    if (this.coarseMq) {
      if (typeof this.coarseMq.removeEventListener === 'function') this.coarseMq.removeEventListener('change', this.onMediaChange);
      else if (typeof this.coarseMq.removeListener === 'function') this.coarseMq.removeListener(this.onMediaChange);
    }
    this.orientation.destroy();
    this.chapter.destroy();
    this.dialogue.destroy();
    this.info.destroy();
    this.pause.destroy();
    this.ending.destroy();
    this.title.destroy();
    this.select.destroy();
    this.loading.destroy();
    this.fatal.destroy();
    this.toast.destroy();
    this.hud.destroy();
    this.touch.destroy();
    this.resetInput();
    this.stage.remove();
    const r = this.root;
    r.classList.remove('ui-root', 'is-touch', ...SCREEN_CLASSES, ...OVERLAY_CLASSES);
    for (const key of ['screen', 'touch', 'pause', 'dialogue', 'dialogueVariant', 'chapter', 'info', 'ending', 'muted', 'volume', 'orientation', 'overlay']) {
      delete r.dataset[key];
    }
  }

  /* ==================================================================== */
  /* State helpers                                                        */
  /* ==================================================================== */

  private computeTouchMode(): boolean {
    try {
      const forced = new URLSearchParams(window.location.search).get('touch') === '1';
      if (forced) return true;
    } catch {
      /* ignore */
    }
    return !!(this.coarseMq && this.coarseMq.matches);
  }

  private syncMetaAttrs(): void {
    if (!this.root) return;
    this.root.dataset.muted = this.muted ? 'true' : 'false';
    this.root.dataset.volume = this.volume.toFixed(2);
  }

  private syncRoot(): void {
    if (this.destroyed || !this.root) return;
    const r = this.root;
    const pauseOpen = this.pause.isOpen();
    const dialogueOpen = this.dialogue.isOpen();
    const chapterOpen = this.chapter.isOpen();
    const infoOpen = this.info.isOpen();
    const endingOpen = this.screen === 'ending';
    const orientationBlocked = this.orientation ? this.orientation.isBlocked() : false;

    r.dataset.screen = this.screen;
    r.dataset.touch = this.touchMode ? '1' : '0';
    r.classList.toggle('is-touch', this.touchMode);
    for (const cls of SCREEN_CLASSES) {
      r.classList.toggle(cls, cls === `screen-${this.screen}`);
    }
    r.classList.toggle('overlay-pause', pauseOpen);
    r.classList.toggle('overlay-dialogue', dialogueOpen);
    r.classList.toggle('overlay-chapter', chapterOpen);
    r.classList.toggle('overlay-info', infoOpen);
    r.classList.toggle('overlay-ending', endingOpen);
    r.classList.toggle('overlay-orientation', orientationBlocked);
    r.dataset.pause = pauseOpen ? '1' : '0';
    r.dataset.dialogue = dialogueOpen ? '1' : '0';
    if (!dialogueOpen) delete r.dataset.dialogueVariant;
    r.dataset.chapter = chapterOpen ? '1' : '0';
    r.dataset.info = infoOpen ? '1' : '0';
    r.dataset.ending = endingOpen ? '1' : '0';
    r.dataset.orientation = orientationBlocked ? 'blocked' : 'ok';

    const touchVisible =
      this.touchMode &&
      this.screen === 'game' &&
      !pauseOpen &&
      !dialogueOpen &&
      !chapterOpen &&
      !infoOpen &&
      !orientationBlocked &&
      !endingOpen;

    if (!touchVisible) this.touch.reset();
    this.touch.setVisible(touchVisible);
  }

  private resetInput(): void {
    try {
      gameInput.setTouchAxis(0, 0);
      gameInput.setAttackHeld(false);
    } catch {
      /* ignore */
    }
  }

  private clearPausePending(): void {
    this.pausePending = false;
    if (this.pausePendingTimer) {
      window.clearTimeout(this.pausePendingTimer);
      this.pausePendingTimer = 0;
    }
  }

  private requestPause(): void {
    if (this.destroyed || this.screen !== 'game') return;
    if (this.pause.isOpen() || this.chapter.isOpen() || this.dialogue.isOpen() || this.ending.isOpen()) return;
    if (this.info.isOpen() || this.orientation.isBlocked()) return;
    if (this.pausePending) return;
    this.pausePending = true;
    this.pausePendingTimer = window.setTimeout(() => {
      this.pausePending = false;
      this.pausePendingTimer = 0;
    }, 600);
    this.hooks.onPause();
  }

  private closePauseForOverlay(): void {
    if (this.pause.isOpen()) {
      this.pause.hide();
      this.clearPausePending();
    }
  }

  private closeOverlaysForSystemScreen(): void {
    this.chapter.forceResolve();
    this.dialogue.forceResolve();
    this.closePauseForOverlay();
    if (this.info.isOpen()) this.info.close(true);
    this.clearPausePending();
  }

  private hidePrimaryScreens(): void {
    this.title.hide();
    this.select.hide();
    this.ending.hide();
  }

  private onOrientationChange(_blocked: boolean): void {
    if (this.destroyed) return;
    this.resetInput();
    this.syncRoot();
  }

  /* ==================================================================== */
  /* Global keyboard + resize                                             */
  /* ==================================================================== */

  private onKeyDown = (event: KeyboardEvent): void => {
    if (this.destroyed) return;
    if (isEditableTarget(event.target)) return;

    // The help / credits modal sits above everything (including pause).
    if (this.info.isOpen()) {
      if (this.info.handleKey(event)) event.preventDefault();
      return;
    }
    // Chapter card consumes Space / Enter and shields Esc from the pause path.
    if (this.chapter.isOpen()) {
      if (this.chapter.handleKey(event)) event.preventDefault();
      return;
    }
    // Pause menu (Esc resumes; Esc inside confirm/reader closes that layer).
    if (this.pause.isOpen()) {
      if (this.pause.handleKey(event)) event.preventDefault();
      return;
    }
    // Dialogue: Space/Enter advance, Esc is swallowed (never opens pause).
    if (this.dialogue.isOpen()) {
      if (this.dialogue.handleKey(event)) event.preventDefault();
      return;
    }
    if (this.screen === 'select') {
      if (this.select.handleKey(event)) event.preventDefault();
      return;
    }
    if (this.screen === 'title' || this.screen === 'ending' || this.screen === 'loading' || this.screen === 'fatal') {
      return;
    }
    if (this.screen === 'game') {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!event.repeat) this.requestPause();
      }
    }
  };

  private onResize = (): void => {
    if (this.destroyed) return;
    const next = this.computeTouchMode();
    if (next !== this.touchMode) {
      this.touchMode = next;
      this.syncRoot();
    }
  };

  private onMediaChange = (): void => {
    if (this.destroyed) return;
    const next = this.computeTouchMode();
    if (next !== this.touchMode) {
      this.touchMode = next;
      this.syncRoot();
    }
  };
}

export function createGameUI(root: HTMLElement, hooks: UIHooks): GameUI {
  return new GameUiApp(root, hooks);
}
