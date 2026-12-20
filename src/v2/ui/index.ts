/**
 * v2.0 realistic cinematic UI — orchestrator.
 * Exports `createV2UI(root, hooks): V2UI` and all contract types.
 */
import type {
  ArchiveModel, BaseModel, ChapterCardModel, DialogueData, DialogueResult, EndingModel,
  GameOverModel, HudModel, PauseModel, PrologueModel, SelectModel, Settings, SettingsPatch,
  TitleModel, ToastKind, ToastOptions, UIHooks, UIModal, V2UI,
} from './contract';
import { clamp, esc, iconHtml, refreshIcons, settingsSnapshot, type Images } from './dom';
import type { ScreenController, ScreenHost } from './host';
import { HudView } from './hud';
import { DialogueScreen } from './dialogue';
import { ArchiveScreen, BaseScreen, PauseScreen } from './pause';
import { EndingScreen, GameOverScreen } from './ending';
import {
  createChapterCardScreen, createPrologueScreen, createSelectScreen, createTitleScreen,
  TitleScreen, TimedDismissScreen,
} from './title';

export * from './contract';

const TOAST_ICON: Record<ToastKind, string> = {
  info: 'ui:radio', success: 'ui:save', warn: 'ui:danger', danger: 'ui:danger', pickup: 'item:medkit', quest: 'ui:quest',
};

const DEFAULT_SETTINGS: Settings = { volume: 0.8, muted: false, voiceEnabled: true, aimAssist: true };

class V2UIApp implements V2UI {
  private readonly el: HTMLElement;
  private readonly modalLayer: HTMLElement;
  private readonly toastLayer: HTMLElement;
  private readonly hud: HudView;
  private images: Images = {};
  private settings: Settings = { ...DEFAULT_SETTINGS };
  private modal: UIModal = 'none';
  private activeScreen: ScreenController | null = null;
  private gameVisible = false;
  private voicePlaying = false;
  private voiceKey: string | null = null;
  private destroyed = false;
  private readonly toastTimers = new Map<HTMLElement, number>();
  private readonly host: ScreenHost;

  constructor(private readonly root: HTMLElement, private readonly hooks: UIHooks) {
    this.el = document.createElement('div');
    this.el.className = 'v2ui';
    this.el.dataset.modal = 'none';
    this.el.dataset.game = '0';
    this.el.innerHTML = '<div class="v2-modal-layer" hidden></div><div class="v2-toast-layer" aria-live="polite" aria-atomic="false"></div>';
    root.appendChild(this.el);
    this.modalLayer = this.el.querySelector<HTMLElement>('.v2-modal-layer')!;
    this.toastLayer = this.el.querySelector<HTMLElement>('.v2-toast-layer')!;
    const host = { hooks } as ScreenHost;
    Object.defineProperties(host, {
      hooks: { value: hooks, enumerable: true },
      images: { get: () => this.images, enumerable: true },
      settings: { get: () => this.settings, enumerable: true },
      toast: { value: (msg: string, opts?: ToastOptions) => this.toast(msg, opts), enumerable: true },
      applySettings: { value: (patch: Partial<Settings>) => this.applySettings(patch), enumerable: true },
    });
    this.host = host;
    this.hud = new HudView(this.host, () => {
      if (this.modal === 'none' && this.gameVisible) this.hooks.onPauseRequest();
    });
    this.el.appendChild(this.hud.el);
    this.el.appendChild(this.modalLayer);
    this.root.addEventListener('keydown', this.onKeyDown);
    // also listen on window for screens where focus is on body
    window.addEventListener('keydown', this.onWindowKeyDown);
    // Best-effort inline favicon (avoids a stray /favicon.ico request after mount).
    try {
      if (!document.querySelector('link[rel~="icon"]')) {
        const link = document.createElement('link');
        link.rel = 'icon';
        link.href =
          'data:image/svg+xml,' +
          encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="10" fill="#08120e"/><circle cx="32" cy="32" r="24" fill="none" stroke="#e6a94a" stroke-width="4"/><path d="M32 12l8 20 8 8-8 4 4 12-12-9-12 9 4-12-8-4 8-8z" fill="#e6a94a"/></svg>',
          );
        document.head.appendChild(link);
      }
    } catch {
      /* ignore */
    }
  }

  /* ----------------------------- infrastructure ---------------------------- */

  private onWindowKeyDown = (e: KeyboardEvent): void => {
    if (e.defaultPrevented) return;
    const t = e.target as Node | null;
    if (t instanceof Node && this.el.contains(t)) return; // handled by root listener
    if (this.modal === 'none') return;
    this.dispatchKey(e);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.defaultPrevented) return;
    if (this.modal === 'none') return;
    this.dispatchKey(e);
  };

  private dispatchKey(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName?.toUpperCase?.() ?? '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
      // Let range sliders / inputs keep arrow/space behaviour; only Escape bubbles out.
      if (e.key !== 'Escape') return;
    }
    const screen = this.activeScreen;
    if (screen?.handleKey) {
      let handled = false;
      try {
        handled = screen.handleKey(e);
      } catch (err) {
        console.warn('[v2 ui] key handler failed', err);
      }
      if (handled) {
        // Consume the key completely: main.ts also listens on window for Esc/P,
        // and must not turn "Esc closes base/archive/pause" into a fresh pause.
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        return;
      }
    }
    if (e.key === 'Escape') {
      // Fallbacks if a screen didn't consume Escape.
      if (this.modal === 'pause') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        this.hooks.onResume();
      } else if (this.modal === 'base') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        this.hooks.onBaseAction({ type: 'close' });
      } else if (this.modal === 'archive') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        this.hooks.onCloseArchive();
      }
    }
  }

  private clearScreen(): void {
    if (this.activeScreen) {
      try {
        this.activeScreen.dispose?.();
      } catch {
        /* ignore */
      }
      this.activeScreen.el.remove();
      this.activeScreen = null;
    }
    this.modalLayer.innerHTML = '';
    this.modal = 'none';
    this.syncChrome();
  }

  private mount(screen: ScreenController, modal: UIModal): void {
    this.clearScreen();
    this.activeScreen = screen;
    this.modal = modal;
    this.modalLayer.appendChild(screen.el);
    refreshIcons(screen.el, this.images);
    this.syncChrome();
    if (screen instanceof PauseScreen) {
      window.requestAnimationFrame(() => {
        if (this.activeScreen === screen && this.modal === 'pause') screen.syncMapNow();
      });
    }
  }

  private syncChrome(): void {
    this.el.dataset.modal = this.modal;
    this.el.dataset.game = this.gameVisible ? '1' : '0';
    const showHud = this.gameVisible && this.modal === 'none';
    if (showHud) this.hud.show();
    else this.hud.hide();
    this.modalLayer.hidden = this.modal === 'none';
  }

  private applySettings(patch: SettingsPatch): void {
    const next: Settings = {
      volume: typeof patch.volume === 'number' ? clamp(patch.volume, 0, 1) : this.settings.volume,
      muted: typeof patch.muted === 'boolean' ? patch.muted : this.settings.muted,
      voiceEnabled: typeof patch.voiceEnabled === 'boolean' ? patch.voiceEnabled : this.settings.voiceEnabled,
      aimAssist: typeof patch.aimAssist === 'boolean' ? patch.aimAssist : this.settings.aimAssist,
    };
    this.settings = next;
    try {
      this.hooks.onSettingsChange({ ...patch });
    } catch (err) {
      console.warn('[v2 ui] onSettingsChange failed', err);
    }
    if (this.activeScreen instanceof TitleScreen) this.activeScreen.refresh();
  }

  /* --------------------------------- images -------------------------------- */

  setImages(images: Record<string, string>): void {
    this.images = { ...(images ?? {}) };
    this.hud.refreshImages();
    if (this.activeScreen) {
      refreshIcons(this.activeScreen.el, this.images);
      if (this.activeScreen instanceof TitleScreen) this.activeScreen.refresh();
    }
  }

  setSettings(settings: Settings): void {
    this.settings = settingsSnapshot(settings);
    if (this.activeScreen instanceof TitleScreen) this.activeScreen.refresh();
  }

  getModal(): UIModal {
    return this.modal;
  }

  /* --------------------------------- title --------------------------------- */

  showTitle(model: TitleModel): void {
    if (this.destroyed) return;
    this.resetVoiceState();
    if (model.settings) this.settings = settingsSnapshot(model.settings);
    const screen = createTitleScreen(this.host, model);
    this.mount(screen, 'title');
  }

  showSelect(model: SelectModel): void {
    if (this.destroyed) return;
    this.resetVoiceState();
    if (model.settings) this.settings = settingsSnapshot(model.settings);
    const screen = createSelectScreen(this.host, model);
    this.mount(screen, 'select');
  }

  showPrologue(model: PrologueModel): Promise<void> {
    if (this.destroyed) return Promise.resolve();
    this.resetVoiceState();
    const { screen, promise } = createPrologueScreen(this.host, model);
    this.mount(screen, 'prologue');
    promise.then(() => {
      if (this.activeScreen === screen) this.clearScreen();
    });
    return promise;
  }

  hidePrologue(): void {
    const s = this.activeScreen;
    if (s instanceof TimedDismissScreen) {
      s.cancel();
      if (this.activeScreen === s) this.clearScreen();
    } else if (this.modal === 'prologue') {
      this.clearScreen();
    }
  }

  showChapterCard(model: ChapterCardModel): Promise<void> {
    if (this.destroyed) return Promise.resolve();
    this.resetVoiceState();
    const { screen, promise } = createChapterCardScreen(this.host, model);
    this.mount(screen, 'chapter');
    promise.then(() => {
      if (this.activeScreen === screen) this.clearScreen();
    });
    return promise;
  }

  hideChapterCard(): void {
    const s = this.activeScreen;
    if (s instanceof TimedDismissScreen) {
      s.cancel();
      if (this.activeScreen === s) this.clearScreen();
    } else if (this.modal === 'chapter') {
      this.clearScreen();
    }
  }

  /* ---------------------------------- game --------------------------------- */

  startGame(): void {
    if (this.destroyed) return;
    // Hide every modal / title / ending / pause screen and show HUD + touch controls.
    this.clearScreen();
    this.gameVisible = true;
    this.modal = 'none';
    this.syncChrome();
  }

  stopGame(): void {
    if (this.destroyed) return;
    this.gameVisible = false;
    this.hud.hide();
    this.syncChrome();
  }

  setHud(model: HudModel): void {
    if (this.destroyed) return;
    this.el.dataset.touch = model.touch ? '1' : '0';
    this.hud.update(model);
  }

  /* --------------------------------- toasts -------------------------------- */

  toast(message: string, opts: ToastOptions = {}): void {
    if (this.destroyed || !message) return;
    const kind: ToastKind = opts.kind ?? 'info';
    const duration = clamp(opts.durationMs ?? 2600, 900, 8000);
    const node = document.createElement('div');
    node.className = `v2-toast is-${kind}`;
    node.setAttribute('role', kind === 'danger' || kind === 'warn' ? 'alert' : 'status');
    node.innerHTML = `
      <span class="v2-toast-ico">${iconHtml(this.images, TOAST_ICON[kind] ?? 'ui:radio', 16)}</span>
      <div class="v2-toast-main">${opts.title ? `<b>${esc(opts.title)}</b>` : ''}<span>${esc(message)}</span></div>
      <button type="button" class="v2-toast-x" aria-label="关闭提示">×</button>`;
    const remove = (): void => {
      const timer = this.toastTimers.get(node);
      if (timer) window.clearTimeout(timer);
      this.toastTimers.delete(node);
      node.classList.add('is-out');
      window.setTimeout(() => node.remove(), 220);
    };
    node.querySelector('.v2-toast-x')?.addEventListener('click', (e) => {
      e.stopPropagation();
      remove();
    });
    // keep the stack short
    while (this.toastLayer.children.length >= 5) {
      const first = this.toastLayer.firstElementChild as HTMLElement | null;
      if (!first) break;
      const t = this.toastTimers.get(first);
      if (t) window.clearTimeout(t);
      this.toastTimers.delete(first);
      first.remove();
    }
    this.toastLayer.appendChild(node);
    this.toastTimers.set(node, window.setTimeout(remove, duration));
  }

  /* -------------------------------- dialogue ------------------------------- */

  showDialogue(data: DialogueData): Promise<DialogueResult> {
    if (this.destroyed) return Promise.resolve({ skipped: true, choiceId: null });
    // Replace any current screen; previous dialogue resolves as skipped.
    const screen = new DialogueScreen(this.host, data);
    this.mount(screen, 'dialogue');
    if (this.gameVisible) this.hud.hide();
    // DialogueScreen.start() must run after mounting so focus/layout work.
    const promise = screen.start();
    promise.then(() => {
      if (this.activeScreen === screen) this.clearScreen();
    });
    return promise;
  }

  /* ---------------------------------- pause -------------------------------- */

  showPause(model: PauseModel): void {
    if (this.destroyed) return;
    this.resetVoiceState();
    if (model.settings) this.settings = settingsSnapshot(model.settings);
    const screen = new PauseScreen(this.host, model);
    this.mount(screen, 'pause');
  }

  updatePause(model: PauseModel): void {
    if (this.destroyed) return;
    if (model.settings) this.settings = settingsSnapshot(model.settings);
    if (this.activeScreen instanceof PauseScreen) {
      this.activeScreen.update(model);
    } else if (this.modal === 'pause') {
      // Defensive: pause modal but no controller → re-show.
      this.showPause(model);
    }
  }

  hidePause(): void {
    if (this.destroyed) return;
    if (this.modal === 'pause' || this.activeScreen instanceof PauseScreen) {
      this.clearScreen();
    }
  }

  /* ---------------------------------- base --------------------------------- */

  showBase(model: BaseModel): void {
    if (this.destroyed) return;
    const screen = new BaseScreen(this.host, model);
    this.mount(screen, 'base');
  }

  updateBase(model: BaseModel): void {
    if (this.destroyed) return;
    if (this.activeScreen instanceof BaseScreen) this.activeScreen.update(model);
  }

  hideBase(): void {
    if (this.destroyed) return;
    if (this.modal === 'base' || this.activeScreen instanceof BaseScreen) this.clearScreen();
  }

  /* --------------------------------- archive ------------------------------- */

  showArchive(model: ArchiveModel): void {
    if (this.destroyed) return;
    this.voicePlaying = false;
    this.voiceKey = null;
    const screen = new ArchiveScreen(this.host, model);
    this.mount(screen, 'archive');
    screen.setVoicePlaying(false, null);
  }

  hideArchive(): void {
    if (this.destroyed) return;
    if (this.activeScreen instanceof ArchiveScreen || this.modal === 'archive') this.clearScreen();
  }

  /* --------------------------------- ending -------------------------------- */

  showEnding(model: EndingModel): void {
    if (this.destroyed) return;
    // main.ts plays the ending voice ~260ms after showEnding; keep a clean cache
    // and let EndingScreen hold a pending state until the engine listener fires.
    this.voicePlaying = false;
    this.voiceKey = null;
    const screen = new EndingScreen(this.host, model);
    this.mount(screen, 'ending');
  }

  showGameOver(model: GameOverModel): void {
    if (this.destroyed) return;
    this.resetVoiceState();
    const screen = new GameOverScreen(this.host, model);
    this.mount(screen, 'gameover');
  }

  setVoicePlaying(playing: boolean, key?: string | null): void {
    if (this.destroyed) return;
    this.voicePlaying = !!playing;
    this.voiceKey = key ?? null;
    if (this.activeScreen instanceof EndingScreen) this.activeScreen.setVoicePlaying(this.voicePlaying, this.voiceKey);
    else if (this.activeScreen instanceof ArchiveScreen) this.activeScreen.setVoicePlaying(this.voicePlaying, this.voiceKey);
  }

  private resetVoiceState(): void {
    this.voicePlaying = false;
    this.voiceKey = null;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.root.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keydown', this.onWindowKeyDown);
    for (const t of this.toastTimers.values()) window.clearTimeout(t);
    this.toastTimers.clear();
    try {
      this.activeScreen?.dispose?.();
    } catch {
      /* ignore */
    }
    this.activeScreen = null;
    this.hud.hide();
    this.hud.dispose();
    this.el.remove();
  }
}

export function createV2UI(root: HTMLElement, hooks: UIHooks): V2UI {
  return new V2UIApp(root, hooks);
}
