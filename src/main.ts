/**
 * 《侏罗纪公园：失控之夜》 app controller.
 * Owns screen flow, persistence, audio, chapter transitions, endings and the
 * QA debug bridge. The Three.js runtime lives in ./game/session.ts.
 */
import { createGameUI, type ChapterCardData, type GameUI, type SelectData, type SlotInfo, type UIHooks } from './ui';
import { createAudioEngine, type AudioEngine } from './audio';
import { VOICE_PRELOAD } from './audio/voice-manifest';
import { loadWorldArt, type LoadedArt } from './game/renderer';
import { GameSession } from './game/session';
import {
  CHARACTER_IDS,
  type ChapterId,
  type CharacterId,
  type EndingTier,
  type MetaSave,
  type RunSave,
} from './game/types';
import {
  advanceChapter,
  applyEndingUnlock,
  clearRun,
  computeEndingTier,
  createRun,
  loadAllRuns,
  loadMeta,
  loadRun,
  resetAll,
  saveMeta,
  saveRun,
  setMetaSettings,
  getBrowserStorage,
  type StorageLike,
} from './game/save';
import {
  ARCHIVES,
  CHAPTER_COPY,
  ENDINGS,
  PERSONAL_NODES,
  PROLOGUE_COPY,
  TITLE_COPY,
} from './content';
import { SCREEN_ART } from './art/screens';
import { gameInput } from './game/input';

type ScreenName = 'boot' | 'loading' | 'title' | 'select' | 'chapter' | 'game' | 'ending' | 'fatal';

interface AppState {
  screen: ScreenName;
  character?: CharacterId;
  chapter: ChapterId;
  run?: RunSave;
  session?: GameSession;
  paused: boolean;
  orientationPaused: boolean;
  endingTier?: EndingTier;
}

interface DebugStartOptions {
  chapter?: ChapterId;
  phaseId?: string;
  personalNodes?: boolean[];
  archives?: string[];
  skipCards?: boolean;
  skipIntro?: boolean;
  character?: CharacterId;
}

function normalizeNodes(nodes: boolean[] | undefined, fallback: [boolean, boolean, boolean]): [boolean, boolean, boolean] {
  if (!nodes) return [...fallback] as [boolean, boolean, boolean];
  return [Boolean(nodes[0]), Boolean(nodes[1]), Boolean(nodes[2])];
}

function validCharacter(id: unknown): id is CharacterId {
  return typeof id === 'string' && (CHARACTER_IDS as readonly string[]).includes(id);
}

class App {
  private readonly gameRoot: HTMLElement;
  private readonly ui: GameUI;
  private readonly audio: AudioEngine = createAudioEngine();
  private readonly storage: StorageLike | null;
  private meta: MetaSave;
  private art: LoadedArt | null = null;
  private ready = false;
  private transitioning = false;
  private readonly state: AppState = {
    screen: 'boot',
    chapter: 1,
    paused: false,
    orientationPaused: false,
  };
  private debugInstalled = false;

  constructor(gameRoot: HTMLElement, uiRoot: HTMLElement) {
    this.gameRoot = gameRoot;
    this.storage = getBrowserStorage();
    this.meta = loadMeta(this.storage);
    this.audio.setMuted(Boolean(this.meta.muted));
    this.audio.setVolume(this.meta.volume ?? 0.8);
    this.audio.setVoiceEnabled(this.meta.voice !== false);

    const hooks: UIHooks = {
      onStartNew: (character) => void this.startNew(character),
      onContinue: (character) => void this.continueRun(character),
      onReplay: (character) => void this.startNew(character),
      onOpenSelect: (mode) => this.openSelect(mode),
      onBackToTitle: () => this.goTitle(),
      onPause: () => this.pause(),
      onResume: () => this.resume(),
      onRestartChapter: () => void this.restartChapter(),
      onQuitToTitle: () => this.quitToTitle(),
      onVolumeChange: (volume) => this.setVolume(volume),
      onMuteChange: (muted) => this.setMuted(muted),
      onVoiceToggle: (enabled) => this.setVoiceEnabled(enabled),
      onVoicePlay: (scope, key) => this.playScreenVoice(scope, key),
      onVoiceStop: () => this.stopVoice(),
      onUiSound: (name) => this.playUiSound(name),
      onOrientationBlocked: (blocked) => this.onOrientationBlocked(blocked),
    };
    this.ui = createGameUI(uiRoot, hooks);
    this.audio.setVoiceListener((playing, key) => {
      this.ui.setVoicePlaying?.(playing, key);
    });
    this.installGestureUnlock();
    window.addEventListener('pagehide', () => this.persistSnapshot());
  }

  /* ------------------------------------------------------------------ */
  /* Boot                                                                */
  /* ------------------------------------------------------------------ */

  async init(): Promise<void> {
    this.installFavicon();
    this.state.screen = 'loading';
    this.ui.showLoading('正在进入努布拉岛…');
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    try {
      this.art = await loadWorldArt();
    } catch (err) {
      console.error('[App] failed to load world art', err);
      this.state.screen = 'fatal';
      this.ui.showFatal('无法载入游戏美术资源。请刷新页面或更换支持 WebGL 的现代浏览器后重试。');
      return;
    }
    this.ready = true;
    this.installDebug();
    this.goTitle();
  }

  private installFavicon(): void {
    try {
      const link = document.createElement('link');
      link.rel = 'icon';
      link.type = 'image/svg+xml';
      link.href = SCREEN_ART.faviconUrl;
      document.head.appendChild(link);
      document.title = TITLE_COPY.title;
    } catch {
      /* non-critical */
    }
  }

  private installGestureUnlock(): void {
    const unlock = (): void => {
      void this.audio.unlock().catch(() => undefined);
    };
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true });
    window.addEventListener('touchstart', unlock, { capture: true, passive: true });
  }

  private unlockAudio(): void {
    try {
      void this.audio.unlock().catch(() => undefined);
    } catch {
      /* audio is optional for gameplay */
    }
  }

  private persistSnapshot(): void {
    try {
      if (this.state.run) saveRun(this.state.run, this.storage);
      saveMeta(this.meta, this.storage);
    } catch {
      /* ignore */
    }
  }

  /* ------------------------------------------------------------------ */
  /* Navigation                                                          */
  /* ------------------------------------------------------------------ */

  private cleanupSession(): void {
    const session = this.state.session;
    this.state.session = undefined;
    this.stopVoice();
    gameInput.setEnabled(false);
    gameInput.reset();
    if (session) {
      try {
        session.dispose();
      } catch (err) {
        console.warn('[App] session dispose failed', err);
      }
    }
    this.state.paused = false;
    this.state.orientationPaused = false;
  }

  private hasAnySave(): boolean {
    return Object.keys(loadAllRuns(this.storage)).length > 0;
  }

  private get lastCharacter(): CharacterId | undefined {
    if (validCharacter(this.meta.lastCharacter)) return this.meta.lastCharacter;
    const runs = loadAllRuns(this.storage);
    for (const id of CHARACTER_IDS) {
      if (runs[id]) return id;
    }
    return undefined;
  }

  private goTitle(): void {
    this.cleanupSession();
    this.ui.hidePause();
    this.state.screen = 'title';
    this.state.endingTier = undefined;
    this.audio.setMusic('title');
    this.audio.setRain(0.22);
    this.ui.showTitle({
      hasContinue: this.hasAnySave(),
      lastCharacter: this.lastCharacter,
      muted: Boolean(this.meta.muted),
      volume: this.meta.volume ?? 0.8,
      voiceEnabled: this.meta.voice !== false,
    });
  }

  private openSelect(mode: 'new' | 'continue'): void {
    this.unlockAudio();
    this.cleanupSession();
    this.ui.hidePause();
    this.state.screen = 'select';
    this.audio.setMusic('select');
    this.audio.setRain(0.08);
    const slots = {} as Record<CharacterId, SlotInfo>;
    for (const id of CHARACTER_IDS) {
      const run = loadRun(id, this.storage);
      slots[id] = {
        exists: Boolean(run),
        chapter: run?.chapter,
        checkpointLabel: run?.checkpointLabel,
        archivesCount: run?.archives.length ?? 0,
        personalNodes: run?.personalNodes,
        endings: this.meta.endings[id] ?? { dawn: false, survivor: false },
        updatedAt: run?.updatedAt,
      };
    }
    const data: SelectData = {
      slots,
      lastCharacter: this.lastCharacter,
      mode,
      muted: Boolean(this.meta.muted),
      volume: this.meta.volume ?? 0.8,
    };
    this.ui.showSelect(data);
  }

  private async startNew(character: CharacterId): Promise<void> {
    if (this.transitioning) return;
    this.transitioning = true;
    try {
      this.unlockAudio();
      this.cleanupSession();
      this.ui.hidePause();
      this.ui.hideAll();
      const run = createRun(character, 1);
      clearRun(character, this.storage);
      saveRun(run, this.storage);
      this.meta = { ...this.meta, lastCharacter: character };
      saveMeta(this.meta, this.storage);
      this.state.character = character;
      this.state.chapter = 1;
      this.state.run = run;
      this.state.screen = 'chapter';
      this.state.endingTier = undefined;
      this.audio.setMusic('select');
      this.audio.setRain(0.35);
      await this.showCardWithVoice(
        {
          kind: 'prologue',
          title: PROLOGUE_COPY.title,
          enTitle: PROLOGUE_COPY.enTitle,
          tagline: '努布拉岛 · 1993 年 6 月 11 日',
          location: '风暴夜',
          body: PROLOGUE_COPY.body,
          artUrl: SCREEN_ART.chapterArt.prologue,
          continueLabel: '进入风暴夜',
        },
        'prologue',
      );
      await this.showChapterCardFor(1, run, 'new');
      await this.launchSession(run, undefined, { skipIntro: false });
    } catch (err) {
      console.error('[App] startNew failed', err);
      this.onSessionFatal(err);
    } finally {
      this.transitioning = false;
    }
  }

  private async continueRun(character: CharacterId): Promise<void> {
    if (this.transitioning) return;
    const run = loadRun(character, this.storage);
    if (!run) {
      await this.startNew(character);
      return;
    }
    this.transitioning = true;
    try {
      this.unlockAudio();
      this.cleanupSession();
      this.ui.hidePause();
      this.ui.hideAll();
      this.meta = { ...this.meta, lastCharacter: character };
      saveMeta(this.meta, this.storage);
      this.state.character = character;
      this.state.chapter = run.chapter;
      this.state.run = run;
      this.state.screen = 'chapter';
      this.audio.setMusic('select');
      this.audio.setRain(0.25);
      await this.showChapterCardFor(run.chapter, run, 'continue');
      const startPhaseId = run.checkpointId && run.checkpointId !== 'start' ? run.checkpointId : undefined;
      await this.launchSession(run, startPhaseId, { skipIntro: false });
    } catch (err) {
      console.error('[App] continueRun failed', err);
      this.onSessionFatal(err);
    } finally {
      this.transitioning = false;
    }
  }

  private async showChapterCardFor(chapter: ChapterId, run: RunSave, mode: 'new' | 'continue'): Promise<void> {
    const meta = CHAPTER_COPY[chapter];
    const isContinue = mode === 'continue';
    const body = isContinue
      ? [`继续第 ${chapter} 章 · ${meta.location}`, `最近检查点：${run.checkpointLabel || '章节起点'}`]
      : [];
    this.preloadChapterVoice(chapter);
    await this.showCardWithVoice(
      {
        kind: 'chapter',
        chapter,
        title: meta.title,
        enTitle: meta.enTitle,
        tagline: meta.tagline,
        location: meta.location,
        body,
        artUrl: SCREEN_ART.chapterArt[String(chapter) as '1' | '2' | '3'],
        continueLabel: isContinue ? '继续行动' : '进入章节',
      },
      `chapter:${chapter}`,
    );
  }

  private async launchSession(run: RunSave, startPhaseId: string | undefined, opts: { skipIntro?: boolean } = {}): Promise<void> {
    if (!this.art) throw new Error('World art is not loaded');
    this.cleanupSession();
    this.ui.hidePause();
    this.state.run = run;
    this.state.character = run.character;
    this.state.chapter = run.chapter;
    this.state.screen = 'game';
    this.state.paused = false;
    this.state.orientationPaused = false;
    this.state.endingTier = undefined;
    this.unlockAudio();
    this.preloadChapterVoice(run.chapter);
    const session = new GameSession({
      character: run.character,
      chapter: run.chapter,
      run,
      startPhaseId,
      skipIntro: opts.skipIntro ?? false,
      ui: this.ui,
      audio: this.audio,
      art: this.art,
      container: this.gameRoot,
      callbacks: {
        onSave: (snapshot) => this.onSessionSave(snapshot),
        onChapterComplete: (snapshot, chapter) => {
          void this.onChapterComplete(snapshot, chapter);
        },
        onFatal: (err) => this.onSessionFatal(err),
      },
    });
    this.state.session = session;
    try {
      await session.start();
    } catch (err) {
      if (this.state.session === session) {
        this.state.session = undefined;
        this.onSessionFatal(err);
      }
    }
  }

  private onSessionSave(snapshot: RunSave): void {
    this.state.run = snapshot;
    saveRun(snapshot, this.storage);
    this.meta = { ...this.meta, lastCharacter: snapshot.character };
    saveMeta(this.meta, this.storage);
  }

  private onSessionFatal(err: unknown): void {
    console.error('[App] session fatal', err);
    this.cleanupSession();
    this.state.screen = 'fatal';
    this.audio.setMusic('silence');
    this.audio.setRain(0);
    this.ui.showFatal('游戏运行时出现异常。请刷新页面重试；若问题持续，请查看浏览器控制台。');
  }

  private async restartChapter(): Promise<void> {
    if (this.transitioning || !this.state.run || !this.state.session) {
      this.ui.hidePause();
      return;
    }
    this.transitioning = true;
    try {
      this.ui.hidePause();
      this.ui.hideAll();
      this.cleanupSession();
      const current = this.state.run;
      const run: RunSave = {
        ...current,
        checkpointId: 'start',
        checkpointLabel: '章节起点',
        archives: [...current.archives],
        personalNodes: [...current.personalNodes] as [boolean, boolean, boolean],
        updatedAt: Date.now(),
      };
      saveRun(run, this.storage);
      this.state.run = run;
      this.state.screen = 'game';
      await this.launchSession(run, undefined, { skipIntro: false });
    } catch (err) {
      console.error('[App] restartChapter failed', err);
      this.onSessionFatal(err);
    } finally {
      this.transitioning = false;
    }
  }

  private quitToTitle(): void {
    this.persistSnapshot();
    this.goTitle();
  }

  /* ------------------------------------------------------------------ */
  /* Pause / orientation / audio                                         */
  /* ------------------------------------------------------------------ */

  private pause(): void {
    const session = this.state.session;
    if (!session || this.state.screen !== 'game' || this.state.paused) return;
    if (!session.isPlaying()) return;
    this.stopVoice();
    session.setPaused(true);
    this.state.paused = true;
    const run = this.state.run ?? session.run;
    if (this.meta.voice !== false) {
      const archiveKeys = Object.values(VOICE_PRELOAD.archives).flat();
      if (archiveKeys.length) void this.audio.preloadVoice(archiveKeys);
    }
    this.ui.showPause({
      character: session.character,
      chapter: session.chapterId,
      archives: [...run.archives],
      archiveDefs: ARCHIVES,
      personalNodes: [...run.personalNodes] as boolean[],
      personalTitles: PERSONAL_NODES[session.character].map((n) => n.title),
      locked: false,
      muted: Boolean(this.meta.muted),
      volume: this.meta.volume ?? 0.8,
      voiceEnabled: this.meta.voice !== false,
    });
  }

  private resume(): void {
    this.stopVoice();
    const session = this.state.session;
    if (!session) {
      this.ui.hidePause();
      return;
    }
    this.state.paused = false;
    session.setPaused(false);
    this.ui.hidePause();
  }

  private onOrientationBlocked(blocked: boolean): void {
    const session = this.state.session;
    if (!session || this.state.screen !== 'game') return;
    if (blocked) {
      if (!this.state.paused && session.isPlaying()) {
        session.setPaused(true);
        this.state.orientationPaused = true;
      }
    } else if (this.state.orientationPaused) {
      this.state.orientationPaused = false;
      if (!this.state.paused) session.setPaused(false);
    }
  }

  private setVolume(volume: number): void {
    const v = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.8));
    this.meta = setMetaSettings(this.meta, { volume: v });
    saveMeta(this.meta, this.storage);
    this.audio.setVolume(v);
  }

  private setMuted(muted: boolean): void {
    this.meta = setMetaSettings(this.meta, { muted: Boolean(muted) });
    saveMeta(this.meta, this.storage);
    this.audio.setMuted(Boolean(muted));
    if (!muted) this.unlockAudio();
  }

  private playUiSound(name: 'click' | 'back' | 'confirm'): void {
    this.unlockAudio();
    const sfx = name === 'back' ? 'ui_back' : name === 'confirm' ? 'ui_confirm' : 'ui_click';
    this.audio.playSfx(sfx, { volume: 0.55 });
  }

  private setVoiceEnabled(enabled: boolean): void {
    const on = Boolean(enabled);
    this.meta = setMetaSettings(this.meta, { voice: on });
    saveMeta(this.meta, this.storage);
    this.audio.setVoiceEnabled(on);
    if (!on) {
      this.stopVoice();
      this.ui.setVoicePlaying?.(false, null);
    }
  }

  /** Stop the current narration/voice clip and tell the UI (if it listens). */
  private stopVoice(): void {
    this.audio.stopVoice();
  }

  /** UI 「朗读结局 / 朗读档案」buttons route here. */
  private playScreenVoice(scope: 'ending' | 'archive', key?: string): void {
    if (this.meta.voice === false) return;
    this.unlockAudio();
    if (scope === 'ending') {
      const character = this.state.character;
      const tier = this.state.endingTier;
      if (!character || !tier || this.state.screen !== 'ending') return;
      this.audio.playVoice(`ending:${character}:${tier}`);
      return;
    }
    if (!key) return;
    this.audio.playVoice(`archive:${key}`);
  }

  private preloadChapterVoice(chapter: ChapterId): void {
    if (this.meta.voice === false) return;
    const keys = VOICE_PRELOAD.chapters[String(chapter) as '1' | '2' | '3'] ?? [];
    if (keys.length) void this.audio.preloadVoice(keys);
  }

  /**
   * Show a prologue/chapter card and auto-read it with the narrator voice.
   * The card never auto-advances: any click/Space/continue cuts the voice and
   * resolves; the pending play (if any) is cancelled by stopVoice().
   */
  private async showCardWithVoice(data: ChapterCardData, voiceKey: string): Promise<void> {
    const voiceOn = this.meta.voice !== false;
    if (voiceOn) void this.audio.preloadVoice([voiceKey]);
    const shown = this.ui.showChapterCard(data);
    if (voiceOn) this.audio.playVoice(voiceKey);
    try {
      await shown;
    } finally {
      this.stopVoice();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Chapter completion & endings                                        */
  /* ------------------------------------------------------------------ */

  private async onChapterComplete(run: RunSave, chapter: ChapterId): Promise<void> {
    if (this.transitioning) return;
    this.transitioning = true;
    try {
      this.cleanupSession();
      this.ui.hidePause();
      this.state.run = run;
      this.state.character = run.character;
      this.meta = { ...this.meta, lastCharacter: run.character };
      saveMeta(this.meta, this.storage);
      if (chapter < 3) {
        const nextRun = advanceChapter(run);
        saveRun(nextRun, this.storage);
        this.state.run = nextRun;
        this.state.chapter = nextRun.chapter;
        this.state.screen = 'chapter';
        this.ui.hideAll();
        this.audio.setMusic('select');
        this.audio.setRain(0.15);
        await this.showChapterCardFor(nextRun.chapter, nextRun, 'new');
        await this.launchSession(nextRun, undefined, { skipIntro: false });
      } else {
        const tier = computeEndingTier(run.personalNodes);
        this.showEndingFor(run, tier, { clearSlot: true });
      }
    } catch (err) {
      console.error('[App] chapter transition failed', err);
      this.onSessionFatal(err);
    } finally {
      this.transitioning = false;
    }
  }

  private showEndingFor(run: RunSave, tier: EndingTier, opts: { clearSlot: boolean }): void {
    const character = run.character;
    const { meta, isNewUnlock } = applyEndingUnlock(this.meta, character, tier);
    this.meta = { ...meta, lastCharacter: character };
    saveMeta(this.meta, this.storage);
    if (opts.clearSlot) clearRun(character, this.storage);
    this.cleanupSession();
    this.ui.hidePause();
    this.ui.hideAll();
    this.audio.setMusic('ending');
    this.audio.setRain(0.14);
    this.audio.playSfx('boat', { volume: 0.55 });
    const ending =
      ENDINGS.find((e) => e.character === character && e.tier === tier) ??
      ENDINGS.find((e) => e.character === character) ??
      ENDINGS[0];
    this.state.screen = 'ending';
    this.state.character = character;
    this.state.chapter = 3;
    this.state.run = run;
    this.state.endingTier = tier;
    this.state.session = undefined;
    this.state.paused = false;
    this.ui.showEnding({
      character,
      tier,
      ending,
      personalNodes: [...run.personalNodes] as boolean[],
      personalTitles: PERSONAL_NODES[character].map((n) => n.title),
      archives: [...run.archives],
      archiveDefs: ARCHIVES,
      totalArchives: ARCHIVES.length,
      timeMs: run.timeMs,
      deaths: run.deaths,
      isNewUnlock,
      unlocks: this.meta.endings[character] ?? { dawn: false, survivor: false },
      voiceEnabled: this.meta.voice !== false,
    });
    // Q8-A: auto-read the ending (title + quote + 3 paragraphs) in the chosen
    // character's own voice. Any footer action calls cleanupSession → stopVoice.
    if (this.meta.voice !== false) {
      this.unlockAudio();
      this.audio.playVoice(`ending:${character}:${tier}`);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Debug bridge for QA                                                 */
  /* ------------------------------------------------------------------ */

  private debugStartRun(character: CharacterId, opts: DebugStartOptions = {}): Promise<void> {
    return (async () => {
      if (!validCharacter(character)) character = 'grant';
      const chapter = (opts.chapter ?? 1) as ChapterId;
      const run = createRun(character, chapter);
      run.archives = opts.archives ? [...new Set(opts.archives)] : [];
      run.personalNodes = normalizeNodes(opts.personalNodes, [false, false, false]);
      run.checkpointId = opts.phaseId ?? 'start';
      run.checkpointLabel = '调试起点';
      saveRun(run, this.storage);
      this.meta = { ...this.meta, lastCharacter: character };
      saveMeta(this.meta, this.storage);
      this.state.character = character;
      this.state.chapter = chapter;
      this.state.run = run;
      this.state.screen = 'game';
      this.ui.hideAll();
      this.ui.hidePause();
      await this.launchSession(run, opts.phaseId, { skipIntro: opts.skipIntro ?? true });
    })();
  }

  private debugJumpToChapter(chapter: ChapterId, opts: DebugStartOptions = {}): Promise<void> {
    return (async () => {
      const character = validCharacter(opts.character)
        ? opts.character
        : this.state.character ?? 'grant';
      const existing = this.state.run && this.state.run.character === character ? this.state.run : null;
      const base = existing ?? createRun(character, chapter);
      const run: RunSave = {
        ...base,
        character,
        chapter,
        archives: opts.archives ? [...new Set(opts.archives)] : [...base.archives],
        personalNodes: normalizeNodes(opts.personalNodes, base.personalNodes),
        checkpointId: opts.phaseId ?? 'start',
        checkpointLabel: '调试起点',
        updatedAt: Date.now(),
      };
      saveRun(run, this.storage);
      this.meta = { ...this.meta, lastCharacter: character };
      saveMeta(this.meta, this.storage);
      this.state.character = character;
      this.state.chapter = chapter;
      this.state.run = run;
      this.state.screen = 'game';
      this.ui.hideAll();
      this.ui.hidePause();
      await this.launchSession(run, opts.phaseId, { skipIntro: opts.skipIntro ?? true });
    })();
  }

  private debugShowEnding(character: CharacterId, tier: EndingTier): void {
    if (!validCharacter(character)) character = 'grant';
    const existing = this.state.run && this.state.run.character === character && this.state.run.chapter === 3 ? this.state.run : null;
    const run: RunSave = existing
      ? { ...existing, archives: [...existing.archives] }
      : {
          ...createRun(character, 3),
          archives: ARCHIVES.map((a) => a.id),
          personalNodes: tier === 'dawn' ? [true, true, true] : [true, true, false],
          timeMs: 19 * 60 * 1000 + 42 * 1000,
          deaths: 0,
        };
    this.showEndingFor(run, tier, { clearSlot: false });
  }

  private installDebug(): void {
    if (this.debugInstalled) return;
    this.debugInstalled = true;
    const debug = {
      version: '1.1.0',
      getState: () => {
        const session = this.state.session;
        const sessionState = session ? session.debugState() : null;
        return {
          ready: this.ready,
          screen: this.state.screen,
          uiScreen: (document.getElementById('ui-root') as HTMLElement | null)?.dataset.screen ?? null,
          character: this.state.character ?? null,
          chapter: this.state.chapter,
          paused: this.state.paused,
          orientationPaused: this.state.orientationPaused,
          endingTier: this.state.endingTier ?? null,
          run: this.state.run
            ? {
                ...this.state.run,
                archives: [...this.state.run.archives],
                personalNodes: [...this.state.run.personalNodes],
              }
            : null,
          meta: {
            ...this.meta,
            endings: Object.fromEntries(
              CHARACTER_IDS.map((id) => [id, { ...(this.meta.endings[id] ?? { dawn: false, survivor: false }) }]),
            ),
          },
          hasContinue: this.hasAnySave(),
          session: sessionState,
          audio: {
            muted: this.audio.getMuted(),
            volume: this.audio.getVolume(),
            voiceEnabled: this.audio.getVoiceEnabled(),
            voicePlaying: this.audio.isVoicePlaying(),
            voiceKey: this.audio.getVoiceKey(),
          },
        };
      },
      startRun: (character: CharacterId, opts?: DebugStartOptions) => this.debugStartRun(character, opts),
      jumpToChapter: (chapter: ChapterId, opts?: DebugStartOptions) => this.debugJumpToChapter(chapter, opts),
      startNew: (character: CharacterId, opts?: DebugStartOptions) => this.debugStartRun(character, opts),
      continueRun: (character: CharacterId) => this.continueRun(character),
      openSelect: (mode: 'new' | 'continue' = 'new') => this.openSelect(mode),
      returnToTitle: () => this.goTitle(),
      advancePhase: () => {
        this.state.session?.debugAdvancePhase();
        return true;
      },
      finishChapterNow: (skipOutro = true) => {
        const session = this.state.session;
        if (!session) return false;
        session.debugFinishChapterNow(skipOutro);
        return true;
      },
      completeNode: (index: number) => {
        const session = this.state.session;
        if (session) return session.debugCompleteNode(index);
        if (this.state.run && index >= 0 && index <= 2) {
          this.state.run.personalNodes[index] = true;
          saveRun(this.state.run, this.storage);
          return true;
        }
        return false;
      },
      useInteractable: (id: string) => this.state.session?.debugUseInteractable(id) ?? false,
      listInteractables: () => this.state.session?.debugListInteractables() ?? [],
      teleport: (x: number, y: number) => {
        if (!this.state.session) return false;
        this.state.session.debugTeleport(x, y);
        return true;
      },
      teleportTo: (target: string | 'objective' | 'node' | 'archive') => {
        const session = this.state.session;
        if (!session) return false;
        const items = session.debugListInteractables();
        let dest: { x: number; y: number } | null = null;
        if (target === 'objective') dest = session.debugGetObjectiveTarget();
        else if (target === 'node') {
          const item = items.find((i) => i.kind === 'node' || i.id.startsWith('node-'));
          if (item) dest = { x: item.x, y: item.y };
        } else if (target === 'archive') {
          const item = items.find((i) => i.kind === 'archive');
          if (item) dest = { x: item.x, y: item.y };
        } else {
          const item = items.find((i) => i.id === target);
          if (item) dest = { x: item.x, y: item.y };
        }
        if (!dest) return false;
        session.debugTeleport(dest.x, dest.y);
        return true;
      },
      damagePlayer: (amount: number) => {
        this.state.session?.debugDamagePlayer(amount);
        return true;
      },
      killPlayer: () => {
        this.state.session?.debugKillPlayer();
        return true;
      },
      setHp: (hp: number) => {
        this.state.session?.debugSetHp(hp);
        return true;
      },
      setGodMode: (enabled: boolean) => {
        this.state.session?.debugSetGodMode(Boolean(enabled));
        return true;
      },
      setNodes: (nodes: boolean[]) => {
        const next = normalizeNodes(nodes, [false, false, false]);
        if (this.state.session) this.state.session.debugSetNodes(next);
        else if (this.state.run) {
          this.state.run.personalNodes = next;
          saveRun(this.state.run, this.storage);
        }
        return true;
      },
      setArchives: (ids: string[]) => {
        const clean = [...new Set(ids)];
        if (this.state.session) this.state.session.debugSetArchives(clean);
        else if (this.state.run) {
          this.state.run.archives = clean;
          saveRun(this.state.run, this.storage);
        }
        return true;
      },
      showEnding: (character: CharacterId, tier: EndingTier) => {
        this.debugShowEnding(character, tier);
        return true;
      },
      pause: () => {
        this.pause();
        return this.state.paused;
      },
      resume: () => {
        this.resume();
        return !this.state.paused;
      },
      setMuted: (muted: boolean) => {
        this.setMuted(Boolean(muted));
        return true;
      },
      setVolume: (volume: number) => {
        this.setVolume(volume);
        return true;
      },
      setVoiceEnabled: (enabled: boolean) => {
        this.setVoiceEnabled(Boolean(enabled));
        return true;
      },
      stopVoice: () => {
        this.stopVoice();
        return true;
      },
      audioDebug: () => {
        const engine = this.audio as unknown as { debug?: () => unknown };
        return typeof engine.debug === 'function' ? engine.debug() : null;
      },
      resetAll: () => {
        this.cleanupSession();
        resetAll(this.storage);
        this.meta = loadMeta(this.storage);
        this.audio.setMuted(Boolean(this.meta.muted));
        this.audio.setVolume(this.meta.volume ?? 0.8);
        this.audio.setVoiceEnabled(this.meta.voice !== false);
        this.stopVoice();
        this.state.run = undefined;
        this.state.character = undefined;
        this.state.chapter = 1;
        this.state.screen = 'title';
        this.state.endingTier = undefined;
        this.ui.hideAll();
        this.goTitle();
        return true;
      },
    };
    (window as unknown as { __JP_DEBUG__?: typeof debug }).__JP_DEBUG__ = debug;
  }
}

/* -------------------------------------------------------------------- */
/* Entry                                                                 */
/* -------------------------------------------------------------------- */

async function main(): Promise<void> {
  const appRoot = document.getElementById('app');
  if (appRoot) {
    // index.html already contains the two roots; keep a defensive fallback.
    if (!document.getElementById('game-root') || !document.getElementById('ui-root')) {
      appRoot.innerHTML = '<div id="game-root"></div><div id="ui-root"></div>';
    }
  }
  const gameRoot = document.getElementById('game-root');
  const uiRoot = document.getElementById('ui-root');
  if (!gameRoot || !uiRoot) {
    document.body.innerHTML = '<pre style="color:#f4e9cf;padding:24px">无法初始化页面根节点。</pre>';
    return;
  }

  // `?reset=1` wipes all four run slots and meta (endings + settings), then
  // loads a clean title. Touch forcing (`?touch=1`) is left untouched.
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('reset') === '1') {
      resetAll(getBrowserStorage());
      params.delete('reset');
      const query = params.toString();
      const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
      window.history.replaceState(null, '', nextUrl);
    }
  } catch {
    /* ignore malformed query */
  }

  const app = new App(gameRoot, uiRoot);
  try {
    await app.init();
  } catch (err) {
    console.error('[App] boot failed', err);
    const uiRootEl = document.getElementById('ui-root');
    if (uiRootEl) {
      uiRootEl.innerHTML =
        '<div style="position:fixed;inset:0;display:grid;place-items:center;background:#07110d;color:#f4e9cf;font-family:serif;padding:24px;text-align:center">启动失败。请刷新页面，或使用支持 WebGL 的现代浏览器。</div>';
    }
  }
}

void main();
