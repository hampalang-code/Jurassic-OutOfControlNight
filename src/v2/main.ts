/**
 * v2.0 App: boots art/UI/audio, owns screen flow, meta/saves, chapter cards, endings,
 * voice-over routing, LAN preview and the QA debug bridge. Gameplay lives in GameEngine.
 */
import './game/renderer.css';
import './ui/ui.css';
import {
  createSoundscapeEngine, type SoundscapeEngine,
} from '../audio';
import {
  CHAPTER_LABEL, CHAPTER_REGION, MAIN_STEPS,
} from './game/chapters';
import {
  CHARACTERS, DIFFICULTIES, ENDING_TIER_LABEL, START_SYRINGES,
} from './game/data';
import { GameEngine, type EngineHost } from './game/engine';
import { V2Renderer } from './game/renderer';
import {
  clearRun, getStorage, listSaves, loadMeta, loadRun, resetAll, runSummary, saveMeta, saveRun,
  type StorageLike,
} from './game/save';
import {
  CHARACTER_IDS, NPC_IDS, type ChapterId, type CharacterId, type Difficulty, type EndingTier,
  type MetaSave, type RunSave, type Settings, type TimePhase, type WeaponId,
} from './game/types';
import { loadArtBundle, type LoadedArt } from './art';
import { CONTENT } from './content';
import { nodeId } from './content/ids';
import { MAPS } from './world/maps';
import { InputManager } from './core/input';
import { clamp } from './core/util';
import * as Eco from './game/economy';
import * as Prog from './game/progression';
import {
  createV2UI, type BaseAction, type DialogueData, type EndingAction, type EndingModel,
  type GameOverAction, type GameOverModel, type PrologueModel, type SelectModel,
  type SettingsPatch, type TitleModel, type UIHooks, type V2UI,
} from './ui';

type Screen = 'loading' | 'title' | 'select' | 'prologue' | 'chapter' | 'game' | 'ending' | 'gameover';

const VERSION = 'v2.0.0';

class App {
  private readonly gameRoot: HTMLElement;
  private readonly uiRoot: HTMLElement;
  private readonly storage: StorageLike | null;
  private readonly audio: SoundscapeEngine;
  private readonly input: InputManager;
  private meta: MetaSave;
  private art: LoadedArt | null = null;
  private ui: V2UI | null = null;
  private renderer: V2Renderer | null = null;
  private engine: GameEngine | null = null;
  private run: RunSave | null = null;
  private screen: Screen = 'loading';
  private paused = false;
  private archiveReturn: 'engine' | 'pause' | null = null;
  private archiveResolve: (() => void) | null = null;
  private archiveId: string | null = null;
  private endingVoiceKey: string | null = null;
  private endingCharacter: CharacterId | null = null;
  private endingDifficulty: Difficulty = 'survival';
  private endingModel: EndingModel | null = null;
  private debugInstalled = false;
  private gestureInstalled = false;

  constructor() {
    this.gameRoot = document.getElementById('game-root') ?? document.body;
    this.uiRoot = document.getElementById('ui-root') ?? document.body;
    this.storage = getStorage();
    if (typeof location !== 'undefined' && /[?&]reset=1/.test(location.search)) {
      resetAll(this.storage);
    }
    this.meta = loadMeta(this.storage);
    this.audio = createSoundscapeEngine();
    try {
      this.audio.setMuted(this.meta.settings.muted);
      this.audio.setVolume(this.meta.settings.volume);
      this.audio.setVoiceEnabled(this.meta.settings.voiceEnabled);
    } catch {
      /* ignore */
    }
    this.input = new InputManager(null);
    this.input.setEnabled(false);
  }

  async init(): Promise<void> {
    this.uiRoot.innerHTML = `
      <div class="v2-loading" role="status" aria-live="polite">
        <div class="v2-loading-mark">NUBLAR · 1993</div>
        <h1>侏罗纪公园：失控之夜</h1>
        <p class="v2-loading-sub">v2.0 写实生存重构</p>
        <div class="v2-loading-bar"><span></span></div>
        <p class="v2-loading-note" data-loading-note>正在准备雨林与暴风雨…</p>
        <p class="v2-loading-tip">提示：WASD 移动 · 鼠标瞄准 · E 交互 · Space 闪避 · 推荐佩戴耳机</p>
      </div>`;
    try {
      this.art = await loadArtBundle((label) => {
        const el = this.uiRoot.querySelector('[data-loading-note]');
        if (el) el.textContent = label;
      });
    } catch (err) {
      console.error('[v2] art load failed', err);
      this.uiRoot.innerHTML = `<div class="v2-loading"><h1>画面加载失败</h1><p>请刷新重试；若仍失败，请使用支持 WebGL2 的现代浏览器。</p><pre>${String(err)}</pre></div>`;
      return;
    }
    this.uiRoot.innerHTML = '';
    this.ui = createV2UI(this.uiRoot, this.hooks());
    this.ui.setImages(this.art.images);
    this.ui.setSettings(this.meta.settings);
    this.audio.setVoiceListener((playing, key) => {
      this.ui?.setVoicePlaying(playing, key ?? null);
    });
    this.installGestureUnlock();
    this.installDebug();
    window.addEventListener('keydown', this.onGlobalKeyDown);
    window.addEventListener('pagehide', () => {
      saveMeta(this.storage, this.meta);
    });
    this.goTitle();
  }

  private hooks(): UIHooks {
    return {
      onShowSelect: (mode) => this.goSelect(mode),
      onShowTitle: () => this.goTitle(),
      onStartRun: (character, difficulty, mode) => { void this.startRunFromSelect(character, difficulty, mode); },
      onSettingsChange: (patch) => this.updateSettings(patch),
      onPauseRequest: () => this.pause(),
      onResume: () => this.resume(),
      onQuitToTitle: () => { if (this.ui) this.ui.hidePause(); this.paused = false; this.goTitle(); },
      onTrackQuest: (id) => {
        this.engine?.trackQuest(id);
        if (this.engine && this.ui) this.ui.updatePause(this.engine.buildPauseModelPublic());
      },
      onOpenArchive: (id) => this.openArchiveFromPause(id),
      onCloseArchive: () => this.closeArchive(),
      onBaseAction: (action: BaseAction) => { this.engine?.handleBaseActionPublic(action); },
      onVoicePlay: (scope, key) => this.voicePlay(scope, key),
      onVoiceStop: () => this.audio.stopVoice(),
      onEndingAction: (action) => { void this.onEndingAction(action); },
      onGameOverAction: (action) => { void this.onGameOverAction(action); },
      onTouchMove: (x, y) => this.engine?.touchMove(x, y),
      onTouchAim: (x, y, firing) => this.engine?.touchAim(x, y, firing),
      onTouchSprint: (active) => this.engine?.touchSprint(active),
      onTouchAction: (action) => {
        if (action === 'pause') {
          this.pause();
          return;
        }
        this.engine?.touchAction(action);
      },
    };
  }

  private installGestureUnlock(): void {
    if (this.gestureInstalled) return;
    this.gestureInstalled = true;
    const unlock = (): void => {
      void this.audio.unlock().catch(() => undefined);
    };
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
    window.addEventListener('touchstart', unlock, { capture: true, passive: true });
  }

  private onGlobalKeyDown = (e: KeyboardEvent): void => {
    // UI screen handlers run first and preventDefault when they consumed the key (e.g. Esc
    // closing the safehouse / archive); never turn that same keypress into a pause.
    if (e.defaultPrevented) return;
    if (this.screen !== 'game' || !this.engine) return;
    const k = e.key.toLowerCase();
    if ((k === 'escape' || k === 'p') && this.ui?.getModal() === 'none' && !this.engine.isPaused()) {
      e.preventDefault();
      this.pause();
    }
  };

  /* ------------------------------- settings ------------------------------- */

  private updateSettings(patch: SettingsPatch): void {
    const cur = this.meta.settings;
    const next: Settings = {
      volume: typeof patch.volume === 'number' ? clamp(patch.volume, 0, 1) : cur.volume,
      muted: typeof patch.muted === 'boolean' ? patch.muted : cur.muted,
      voiceEnabled: typeof patch.voiceEnabled === 'boolean' ? patch.voiceEnabled : cur.voiceEnabled,
      aimAssist: typeof patch.aimAssist === 'boolean' ? patch.aimAssist : cur.aimAssist,
    };
    this.meta.settings = next;
    this.audio.setMuted(next.muted);
    this.audio.setVolume(next.volume);
    this.audio.setVoiceEnabled(next.voiceEnabled);
    saveMeta(this.storage, this.meta);
    this.ui?.setSettings(next);
    if (this.engine && this.ui?.getModal() === 'pause') {
      this.ui.updatePause(this.engine.buildPauseModelPublic());
    }
  }

  /* ------------------------------- flow ----------------------------------- */

  private stopEngine(): void {
    if (this.engine) {
      try {
        this.engine.stop();
      } catch {
        /* ignore */
      }
      this.engine = null;
    }
    this.audio.stopVoice();
    this.input.setEnabled(false);
    this.input.reset();
    this.paused = false;
    this.archiveReturn = null;
    this.archiveResolve = null;
    this.archiveId = null;
  }

  private goTitle(): void {
    this.stopEngine();
    this.run = null;
    this.endingModel = null;
    this.endingVoiceKey = null;
    this.endingCharacter = null;
    try {
      this.ui?.hidePause();
      this.ui?.hideBase();
      this.ui?.hideArchive();
    } catch {
      /* ignore */
    }
    this.ui?.stopGame();
    this.screen = 'title';
    try {
      this.audio.setMusic('title');
      this.audio.setRain(0);
    } catch {
      /* ignore */
    }
    this.audio.stopVoice();
    this.ui?.showTitle(this.buildTitleModel());
  }

  private buildTitleModel(): TitleModel {
    const saves = listSaves(this.storage);
    const anySave = Object.keys(saves).length > 0;
    const lastChar = this.meta.lastCharacter ?? (Object.keys(saves)[0] as CharacterId | undefined);
    return {
      title: CONTENT.title.title,
      enTitle: CONTENT.title.enTitle,
      tagline: CONTENT.title.tagline,
      contentWarning: CONTENT.title.contentWarning,
      fanDisclaimer: CONTENT.title.fanDisclaimer,
      aiVoiceNotice: CONTENT.title.aiVoiceNotice,
      credits: CONTENT.title.credits,
      settings: this.meta.settings,
      canContinue: anySave,
      lastCharacterName: lastChar ? CHARACTERS[lastChar]?.name : undefined,
      version: VERSION,
      help: this.buildHelp(),
    };
  }

  private buildHelp() {
    const t = CONTENT.tutorial;
    return {
      controls: t.controls.map((c) => ({ ...c })),
      touchControls: t.touchControls.map((c) => ({ ...c })),
      tips: [...t.tips],
      sections: t.sections.map((s) => ({ title: s.title, body: [...s.body] })),
    };
  }

  private goSelect(mode: 'new' | 'continue'): void {
    this.stopEngine();
    this.run = null;
    this.endingCharacter = null;
    this.endingModel = null;
    this.endingVoiceKey = null;
    this.screen = 'select';
    this.ui?.stopGame();
    try {
      this.audio.setMusic('select');
      this.audio.setRain(0);
    } catch {
      /* ignore */
    }
    this.audio.stopVoice();
    this.ui?.showSelect(this.buildSelectModel(mode));
  }

  private buildSelectModel(mode: 'new' | 'continue'): SelectModel {
    const saves = listSaves(this.storage);
    const firstSave = CHARACTER_IDS.map((c) => saves[c]).find(Boolean);
    const preferred = this.meta.lastCharacter && saves[this.meta.lastCharacter] ? this.meta.lastCharacter : (firstSave?.character ?? this.meta.lastCharacter);
    const difficulty: Difficulty = mode === 'continue'
      ? (firstSave?.difficulty ?? this.meta.lastDifficulty ?? 'survival')
      : (this.meta.lastDifficulty ?? 'survival');
    return {
      mode,
      characters: CHARACTER_IDS.map((id) => {
        const c = CHARACTERS[id];
        const sav = saves[id];
        const loadout = [WEAPON_LABEL[c.start.primary1], c.start.primary2 ? WEAPON_LABEL[c.start.primary2] : null, c.start.tool === 'stun' ? '电击器' : '地质锤'].filter(Boolean) as string[];
        return {
          id, name: c.name, enName: c.enName, role: c.role, tagline: c.tagline,
          bio: CONTENT.characters[id]?.bio ?? '', quote: CONTENT.characters[id]?.quote ?? '',
          skillName: c.skillName, skillDesc: c.skillDesc, passiveName: c.passiveName, passiveDesc: c.passiveDesc,
          startingLoadout: loadout,
          portraitUrl: this.art?.images[`portrait:${id}`] ?? '',
          hasSave: !!sav, saveSummary: sav ? runSummary(sav) : undefined, saveDifficulty: sav?.difficulty,
        };
      }),
      difficulty,
      settings: this.meta.settings,
      lastCharacter: preferred,
      lastDifficulty: this.meta.lastDifficulty,
      help: this.buildHelp(),
    };
  }

  private async startRunFromSelect(character: CharacterId, difficulty: Difficulty, mode: 'new' | 'continue'): Promise<void> {
    if (mode === 'continue') {
      const saved = loadRun(this.storage, character);
      if (saved) {
        this.run = this.normalizeLoadedRun(saved);
        this.meta.lastCharacter = character;
        this.meta.lastDifficulty = saved.difficulty;
        saveMeta(this.storage, this.meta);
        await this.startChapterFlow(this.run, { showPrologue: false });
        return;
      }
    }
    const run = this.createFreshRun(character, difficulty);
    await this.startChapterFlow(run, { showPrologue: true });
  }

  private createFreshRun(character: CharacterId, difficulty: Difficulty): RunSave {
    clearRun(this.storage, character);
    const run = Eco.createRun(character, difficulty, { chapter: 1 });
    // The design keeps the flashlight on by default while battery remains.
    run.player.flashlightOn = true;
    run.checkpoint = 'chapter';
    run.savedAt = Date.now();
    this.run = run;
    this.meta.lastCharacter = character;
    this.meta.lastDifficulty = difficulty;
    saveMeta(this.storage, this.meta);
    saveRun(this.storage, run);
    return run;
  }

  private resetRunForChapter(run: RunSave, chapter: ChapterId): void {
    run.chapter = chapter;
    run.region = CHAPTER_REGION[chapter];
    run.mainStep = 1;
    run.phase = chapter === 1 ? 'day' : chapter === 2 ? 'night' : 'predawn';
    run.flags = {};
    run.events = { done: [], resolved: [] };
    run.explored = '';
    run.discovered = [];
    run.player.x = 0;
    run.player.y = 0;
    run.player.stamina = 100;
    run.player.hp = Math.max(1, Math.min(100, run.player.hp));
    run.player.flashlightOn = run.player.battery > 0.5;
    run.checkpoint = 'chapter';
    run.savedAt = Date.now();
    try {
      Eco.syncDerived(run);
    } catch {
      /* ignore */
    }
  }

  private normalizeLoadedRun(saved: RunSave): RunSave {
    const run = saved;
    const steps = MAIN_STEPS[run.chapter];
    if (!run.flags) run.flags = {};
    if (!run.events) run.events = { done: [], resolved: [] };
    if (!run.discovered) run.discovered = [];
    if (!run.explored) run.explored = '';
    if (!run.archives) run.archives = [];
    if (!run.logs) run.logs = [];
    if (!run.nodes) run.nodes = [];
    if (run.mainStep > steps.length) {
      if (run.chapter < 3) {
        this.resetRunForChapter(run, (run.chapter + 1) as ChapterId);
        saveRun(this.storage, run);
      } else {
        run.mainStep = steps.length;
      }
    }
    if (run.chapter === 1 && run.mainStep >= 3 && run.phase === 'day') run.phase = 'night';
    try {
      Eco.syncDerived(run);
    } catch {
      /* ignore */
    }
    return run;
  }

  private async startChapterFlow(run: RunSave, opts: { showPrologue: boolean }): Promise<void> {
    this.run = run;
    this.screen = opts.showPrologue ? 'prologue' : 'chapter';
    this.paused = false;
    this.input.setEnabled(false);
    this.input.reset();
    this.ui?.stopGame();
    this.audio.stopVoice();
    try {
      this.audio.setMusic(run.chapter === 2 ? 'night' : run.chapter === 3 ? 'dawn' : 'title');
      this.audio.setRain(run.chapter === 2 ? 0.25 : 0.15);
    } catch {
      /* ignore */
    }
    if (opts.showPrologue) {
      const pro: PrologueModel = {
        title: CONTENT.prologue.title, enTitle: CONTENT.prologue.enTitle,
        body: [...CONTENT.prologue.body], artUrl: this.art?.images['prologue'] ?? '',
        voiceEnabled: this.meta.settings.voiceEnabled,
      };
      if (this.meta.settings.voiceEnabled) this.audio.playVoice('prologue', { radio: false });
      await this.ui?.showPrologue(pro).catch(() => undefined);
      this.audio.stopVoice();
      this.meta.prologueSeen = true;
      saveMeta(this.storage, this.meta);
    }
    this.screen = 'chapter';
    const ch = run.chapter;
    const copy = CONTENT.chapters[ch];
    if (this.meta.settings.voiceEnabled) this.audio.playVoice(`chapter:${ch}`, { radio: false });
    await this.ui?.showChapterCard({
      chapter: ch, label: CHAPTER_LABEL[ch], title: copy.title, enTitle: copy.enTitle,
      tagline: copy.tagline, artUrl: this.art?.images[`chapter:${ch}`] ?? '',
      voiceEnabled: this.meta.settings.voiceEnabled,
    }).catch(() => undefined);
    this.audio.stopVoice();
    this.launchEngine(run);
  }

  private host(): EngineHost {
    return {
      content: CONTENT,
      maps: MAPS,
      audio: this.audio,
      ui: this.ui!,
      input: this.input,
      getMeta: () => this.meta,
      getSettings: () => this.meta.settings,
      saveRun: (run, checkpoint) => {
        this.run = run;
        run.checkpoint = checkpoint;
        saveRun(this.storage, run);
        saveMeta(this.storage, this.meta);
      },
      unlockCodex: (kind, id) => {
        const codex = this.meta.codex;
        const arr = kind === 'archive' ? codex.archives : kind === 'log' ? codex.logs : codex.npcs;
        if (!(arr as string[]).includes(id)) (arr as string[]).push(id);
        saveMeta(this.storage, this.meta);
      },
      portraitUrl: (id) => this.art?.images[`portrait:${id}`] ?? '',
      openArchive: (id) => this.openArchiveFromEngine(id),
      onChapterComplete: (run, chapter) => { void this.onChapterComplete(run, chapter); },
      onEnding: (run) => this.showEndingForRun(run),
      onRunFailed: (run, reason) => this.showGameOverForRun(run, reason),
    };
  }

  private launchEngine(run: RunSave): void {
    if (!this.art || !this.ui) return;
    this.run = run;
    if (!this.renderer) {
      this.renderer = new V2Renderer(this.gameRoot, {
        creatures: this.art.creatures, world: this.art.world, icons: this.art.icons,
      });
    }
    this.screen = 'game';
    this.paused = false;
    this.endingModel = null;
    const engine = new GameEngine(this.host(), this.renderer, run);
    this.engine = engine;
    void this.audio.unlock().catch(() => undefined);
    engine.start();
  }

  private async onChapterComplete(run: RunSave, chapter: ChapterId): Promise<void> {
    if (this.engine) {
      this.engine.stop();
      this.engine = null;
    }
    this.audio.stopVoice();
    this.input.setEnabled(false);
    this.input.reset();
    this.run = run;
    if (chapter >= 3) {
      this.showEndingForRun(run);
      return;
    }
    const next = (chapter + 1) as ChapterId;
    this.resetRunForChapter(run, next);
    saveRun(this.storage, run);
    saveMeta(this.storage, this.meta);
    await this.startChapterFlow(run, { showPrologue: false });
  }

  private showEndingForRun(run: RunSave): void {
    if (this.engine) {
      this.engine.stop();
      this.engine = null;
    }
    this.audio.stopVoice();
    this.input.setEnabled(false);
    this.input.reset();
    this.run = run;
    this.screen = 'ending';
    const tier: EndingTier = Eco.endingTier(run);
    const character = run.character;
    const def = CONTENT.endings.find((e) => e.character === character && e.tier === tier);
    if (!def) {
      this.goTitle();
      return;
    }
    const key = `${character}:${tier}`;
    if (!this.meta.endings[character]) this.meta.endings[character] = { dawn: false, survivor: false };
    this.meta.endings[character][tier] = true;
    if (!this.meta.codex.endingsSeen.includes(key)) this.meta.codex.endingsSeen.push(key);
    saveMeta(this.storage, this.meta);
    clearRun(this.storage, character);
    const kills = run.totalKills;
    const rescued = Object.values(run.npcs ?? {}).filter((n) => n.status === 'rescued').length;
    const lost = Object.values(run.npcs ?? {}).some((n) => n.status === 'left' || n.status === 'missing');
    const questFailed = Object.values(run.sideQuests ?? {}).some((q) => q.status === 'failed' || q.status === 'missed');
    const epi: string[] = [];
    if (kills >= 3) epi.push(def.epilogue.hunt);
    else if (kills === 0) epi.push(def.epilogue.mercy);
    if (rescued >= 3) epi.push(def.epilogue.rescue);
    if (lost || questFailed) epi.push(def.epilogue.loss);
    const model: EndingModel = {
      character, characterName: CHARACTERS[character].name, tier, tierLabel: ENDING_TIER_LABEL[tier],
      title: def.title, subtitle: def.subtitle, quote: def.quote, body: [...def.body], epilogue: epi,
      artUrl: this.art?.images[`ending:${key}`] ?? '', voiceKey: def.voiceKey,
      voiceEnabled: this.meta.settings.voiceEnabled, autoRead: this.meta.settings.voiceEnabled,
      stats: {
        kills, trexKilled: run.trexKilled, npcsRescued: rescued, npcsTotal: NPC_IDS.length,
        sideQuestsDone: Object.values(run.sideQuests ?? {}).filter((q) => q.status === 'done').length,
        sideQuestsTotal: CONTENT.sideQuests.length,
        archives: run.archives.length, archivesTotal: CONTENT.archives.length,
        playTime: Eco.formatPlayTime(run.timeSec), difficulty: run.difficulty,
      },
    };
    this.endingModel = model;
    this.endingVoiceKey = def.voiceKey;
    this.endingCharacter = character;
    this.endingDifficulty = run.difficulty;
    this.ui?.stopGame();
    try {
      this.audio.setMusic('ending');
      this.audio.setRain(0.08);
    } catch {
      /* ignore */
    }
    this.ui?.showEnding(model);
    if (this.meta.settings.voiceEnabled) {
      window.setTimeout(() => {
        if (this.screen === 'ending' && this.endingVoiceKey) this.audio.playVoice(this.endingVoiceKey, { radio: false });
      }, 260);
    }
  }

  private showGameOverForRun(run: RunSave, reason: string): void {
    if (this.engine) {
      this.engine.stop();
      this.engine = null;
    }
    this.audio.stopVoice();
    this.input.setEnabled(false);
    this.input.reset();
    this.run = run;
    this.endingCharacter = null;
    this.endingModel = null;
    this.endingVoiceKey = null;
    this.meta.lastCharacter = run.character;
    this.meta.lastDifficulty = run.difficulty;
    this.screen = 'gameover';
    clearRun(this.storage, run.character);
    saveMeta(this.storage, this.meta);
    const causeText: Record<string, string> = {
      trex: '被霸王龙咬碎在黑暗里', raptor: '被迅猛龙群撕开了防线', dilophosaurus: '中了双脊龙的毒液',
      triceratops: '被受惊的三角龙撞倒', brachiosaurus: '被腕龙踩碎', gallimimus: '被受惊的似鸡龙撞倒',
      explosion: '被爆炸吞没', 'electric fence': '被带电围栏夺走了呼吸', debug: '倒在了测试里',
    };
    const msg = `应急针耗尽。你${causeText[reason] ?? '倒在了努布拉岛的雨里'}。`;
    const model: GameOverModel = {
      character: run.character, characterName: CHARACTERS[run.character].name, difficulty: run.difficulty,
      chapter: run.chapter, regionTitle: MAPS[run.region]?.title ?? '', reason,
      message: msg, slotCleared: true, canSelectOther: true,
      stats: {
        playTime: Eco.formatPlayTime(run.timeSec), kills: run.totalKills, archives: run.archives.length,
        sideQuestsDone: Object.values(run.sideQuests ?? {}).filter((q) => q.status === 'done').length,
        npcsRescued: Object.values(run.npcs ?? {}).filter((n) => n.status === 'rescued').length,
      },
    };
    try {
      this.audio.setMusic('silence');
      this.audio.setRain(0.35);
    } catch {
      /* ignore */
    }
    this.audio.playSfx('fail', { volume: 0.7 });
    this.ui?.stopGame();
    this.ui?.showGameOver(model);
  }

  private async onEndingAction(action: EndingAction): Promise<void> {
    const char = this.endingCharacter ?? 'grant';
    const diff = this.endingDifficulty;
    if (action === 'replay') {
      const run = this.createFreshRun(char, diff);
      await this.startChapterFlow(run, { showPrologue: false });
      return;
    }
    if (action === 'select-other') {
      this.goSelect('new');
      return;
    }
    this.goTitle();
  }

  private async onGameOverAction(action: GameOverAction): Promise<void> {
    // Retry always replays the run that just failed (never a previously viewed ending's hero).
    const char = this.run?.character ?? this.lastCharacter() ?? 'grant';
    const diff = this.run?.difficulty ?? this.meta.lastDifficulty ?? 'survival';
    if (action === 'retry') {
      const run = this.createFreshRun(char, diff);
      await this.startChapterFlow(run, { showPrologue: false });
      return;
    }
    if (action === 'select-other') {
      this.goSelect('new');
      return;
    }
    this.goTitle();
  }

  private lastCharacter(): CharacterId | null {
    for (const id of CHARACTER_IDS) {
      if (this.endingCharacter === id) return id;
    }
    return this.meta.lastCharacter ?? null;
  }

  /* ------------------------------- pause ---------------------------------- */

  private pause(): void {
    if (this.screen !== 'game' || !this.engine || this.engine.isPaused()) return;
    if (this.ui?.getModal() !== 'none') return;
    this.paused = true;
    this.engine.pause();
    this.ui?.showPause(this.engine.buildPauseModelPublic());
  }

  private resume(): void {
    if (this.screen !== 'game' || !this.engine) return;
    this.ui?.hidePause();
    this.paused = false;
    this.engine.resume();
  }

  /* ------------------------------ archives -------------------------------- */

  private archiveModel(id: string) {
    const def = CONTENT.archives.find((a) => a.id === id);
    if (!def) return null;
    return {
      id: def.id, title: def.title, source: def.source, chapter: def.chapter, body: [...def.body],
      voiceKey: def.voiceKey, voiceEnabled: this.meta.settings.voiceEnabled, hasNext: false,
    };
  }

  private openArchiveFromEngine(id: string): Promise<void> {
    this.audio.stopVoice();
    this.input.setEnabled(false);
    this.input.reset();
    this.archiveReturn = 'engine';
    this.archiveId = id;
    const model = this.archiveModel(id);
    if (!model) return Promise.resolve();
    this.ui?.showArchive(model);
    return new Promise<void>((resolve) => {
      this.archiveResolve = resolve;
    });
  }

  private openArchiveFromPause(id: string): void {
    if (!this.engine || this.ui?.getModal() !== 'pause') return;
    const model = this.archiveModel(id);
    if (!model) return;
    this.audio.stopVoice();
    this.archiveReturn = 'pause';
    this.archiveId = id;
    this.ui?.hidePause();
    this.ui?.showArchive(model);
  }

  private closeArchive(): void {
    this.audio.stopVoice();
    this.input.reset();
    if (this.archiveReturn === 'pause' && this.engine) {
      this.ui?.hideArchive();
      this.archiveReturn = null;
      this.archiveId = null;
      this.ui?.showPause(this.engine.buildPauseModelPublic());
      return;
    }
    this.ui?.hideArchive();
    this.archiveReturn = null;
    this.archiveId = null;
    if (this.engine) {
      this.input.setEnabled(this.ui?.getModal() === 'none');
    }
    const resolve = this.archiveResolve;
    this.archiveResolve = null;
    if (resolve) resolve();
  }

  private voicePlay(scope: 'ending' | 'archive', key?: string): void {
    if (!this.meta.settings.voiceEnabled) return;
    let clipKey: string | undefined;
    if (scope === 'ending') {
      clipKey = this.endingVoiceKey ?? key;
    } else {
      const id = key ?? this.archiveId;
      clipKey = CONTENT.archives.find((a) => a.id === id)?.voiceKey;
    }
    if (!clipKey) return;
    try {
      this.audio.playVoice(clipKey, { radio: false });
    } catch {
      /* ignore */
    }
  }

  /* -------------------------------- debug --------------------------------- */

  private installDebug(): void {
    if (this.debugInstalled) return;
    this.debugInstalled = true;
    const app = this;
    const dbg: Record<string, unknown> = {
      version: VERSION,
      getState: () => app.debugState(),
      startRun: (character: CharacterId, opts: DebugStartOptions = {}) => app.debugStartRun(character, opts),
      teleport: (x: number, y: number) => app.engine?.debugTeleport(x, y),
      setGodMode: (on: boolean) => app.engine?.setGodMode(on),
      interact: (id: string, force = true) => app.engine?.debugInteract(id, force) ?? Promise.resolve(false),
      damageDino: (id: string | number, amount: number) => app.engine?.debugDamageDino(id, amount) ?? false,
      spawnDino: (species: string, x: number, y: number, behavior?: string) => app.engine?.debugSpawnDino(species as never, x, y, behavior as never) ?? null,
      killAll: () => app.engine?.debugKillAll() ?? 0,
      setPhase: (phase: TimePhase) => app.engine?.debugSetPhase(phase),
      completeMain: () => app.engine?.debugCompleteMain() ?? false,
      openSafehouse: (id?: string) => app.engine?.debugOpenBase(id) ?? false,
      closeBase: () => app.engine?.debugCloseBase(),
      baseAction: (action: BaseAction) => app.engine?.handleBaseActionPublic(action),
      grantWeapon: (id: WeaponId) => app.engine?.debugGrantWeapon(id) ?? false,
      grantItem: (id: string, n = 1) => app.engine?.debugGrantItem(id as never, n) ?? 0,
      grantMaterial: (id: string, n = 5) => app.engine?.debugGrantMaterial(id as never, n) ?? 0,
      acceptQuest: (id: string) => app.engine?.debugAcceptQuest(id) ?? false,
      completeQuest: (id: string) => app.engine?.debugCompleteQuest(id) ?? false,
      triggerEvent: (id: string) => app.engine?.debugTriggerEvent(id) ?? false,
      killPlayer: () => app.engine?.debugKillPlayer(),
      listInteractables: () => app.engine?.debugListInteractables() ?? [],
      setDinoAggro: (id: string, on = true) => app.engine?.debugSetDinoAggro(id, on) ?? false,
      freezeDino: (id: string, facing: number, seconds = 12) => app.engine?.freezeDino(id, facing, seconds) ?? false,
      finishChapter: () => app.engine?.debugCompleteMain() ?? false,
      showEnding: (character: CharacterId, tier: EndingTier = 'dawn', opts: { archives?: number; logs?: number; kills?: number; nodes?: number } = {}) => app.debugShowEnding(character, tier, opts),
      showGameOver: (character: CharacterId = 'grant', reason = 'debug') => app.debugShowGameOver(character, reason),
      gotoTitle: () => app.goTitle(),
      gotoSelect: (mode: 'new' | 'continue' = 'new') => app.goSelect(mode),
      pause: () => app.pause(),
      resume: () => app.resume(),
      setVoiceEnabled: (on: boolean) => app.updateSettings({ voiceEnabled: !!on }),
      stopVoice: () => app.audio.stopVoice(),
      audioDebug: () => app.audio.debug(),
      getEngine: () => app.engine,
      getMeta: () => ({ ...app.meta, settings: { ...app.meta.settings } }),
      getRun: () => app.run,
      getScreen: () => app.screen,
    };
    (window as unknown as { __JP_DEBUG__: Record<string, unknown> }).__JP_DEBUG__ = dbg;
  }

  private debugState(): Record<string, unknown> {
    const eng = this.engine?.getDebugState();
    let audioVoice: Record<string, unknown> = {};
    try {
      const d = this.audio.debug();
      audioVoice = {
        voiceEnabled: d.voice.enabled, voicePlaying: d.voice.playing, voiceKey: d.voice.key,
        manifest: d.voice.manifest, ducked: d.voice.ducked, loaded: d.voice.loaded, failed: d.voice.failed,
        ctxState: d.ctxState, unlocked: d.unlocked,
      };
    } catch {
      /* ignore */
    }
    const base = {
      appScreen: this.screen, modal: this.ui?.getModal() ?? 'none', paused: this.paused,
      meta: {
        voice: this.meta.settings.voiceEnabled, muted: this.meta.settings.muted, volume: this.meta.settings.volume,
        aimAssist: this.meta.settings.aimAssist, endings: this.meta.endings, archives: this.meta.codex.archives,
        logs: this.meta.codex.logs, npcs: this.meta.codex.npcs,
      },
      screens: { prologue: this.screen === 'prologue', chapter: this.screen === 'chapter', ending: this.screen === 'ending', gameover: this.screen === 'gameover' },
      endingKey: this.endingModel ? `${this.endingModel.character}:${this.endingModel.tier}` : null,
      endingVoiceKey: this.endingVoiceKey,
      archiveOpen: this.archiveId,
      audio: audioVoice,
      voiceEnabled: this.meta.settings.voiceEnabled,
      voicePlaying: audioVoice.voicePlaying ?? false,
    };
    if (eng) return { ...eng, ...base, screen: this.screen };
    return { ...base, screen: this.screen, player: null, dinos: [], objective: null };
  }

  private debugStartRun(character: CharacterId, opts: DebugStartOptions = {}): boolean {
    if (!CHARACTER_IDS.includes(character)) return false;
    try {
      this.stopEngine();
      this.ui?.stopGame();
      const difficulty = opts.difficulty ?? 'survival';
      const chapter = (opts.chapter ?? 1) as ChapterId;
      const run = Eco.createRun(character, difficulty, { chapter });
      run.player.flashlightOn = true;
      run.player.x = opts.x ?? MAPS[run.region].entry.x;
      run.player.y = opts.y ?? MAPS[run.region].entry.y;
      run.player.facing = MAPS[run.region].entry.facing ?? 0;
      run.checkpoint = 'chapter';
      let phase: TimePhase = opts.phase ?? (chapter === 1 ? 'day' : chapter === 2 ? 'night' : 'predawn');
      let mainStep = opts.mainStep ?? 1;
      if (!opts.phase) {
        if (chapter === 1 && mainStep >= 3) phase = 'night';
        if (chapter === 3 && mainStep >= 4) phase = 'dawn';
      }
      run.phase = phase;
      run.mainStep = mainStep;
      const flags: Record<string, boolean | number | string> = {};
      if (chapter === 1) {
        if (mainStep >= 2) flags.rangerContacted = true;
        if (mainStep >= 3) { flags.storm = true; flags.powerOn = false; }
        if (mainStep >= 4) flags.powerOn = true;
      } else if (chapter === 2) {
        if (mainStep >= 2) flags.lobbyReached = true;
        if (mainStep >= 3) flags.powerOn = true;
        if (mainStep >= 4) flags.terminalUsed = true;
      } else {
        if (mainStep >= 2) flags.lureReached = true;
        if (mainStep >= 3) flags.powerOn = true;
        if (mainStep >= 4) flags.lureOn = true;
      }
      run.flags = { ...flags, ...(opts.flags ?? {}) };
      if (opts.godMode) {
        /* engine godMode is set after creation */
      }
      this.run = run;
      this.meta.lastCharacter = character;
      this.meta.lastDifficulty = difficulty;
      saveRun(this.storage, run);
      saveMeta(this.storage, this.meta);
      this.launchEngine(run);
      if (opts.godMode) this.engine?.setGodMode(true);
      if (opts.mainStep && chapter === 3 && opts.mainStep >= 4) this.engine?.debugSetPhase('dawn');
      if (opts.godMode) this.engine?.setGodMode(true);
      return true;
    } catch (err) {
      console.error('[v2] debugStartRun failed', err);
      return false;
    }
  }

  private debugShowEnding(character: CharacterId, tier: EndingTier, opts: { archives?: number; logs?: number; kills?: number; nodes?: number } = {}): boolean {
    if (!CHARACTER_IDS.includes(character)) return false;
    this.stopEngine();
    this.ui?.stopGame();
    const run = Eco.createRun(character, 'survival', { chapter: 3 });
    run.mainStep = 5;
    run.phase = 'dawn';
    run.timeSec = 1842;
    run.trexKilled = true;
    run.totalKills = opts.kills ?? 6;
    run.kills.trex = 1;
    run.kills.raptor = Math.max(0, (opts.kills ?? 6) - 3);
    run.kills.dilophosaurus = 1;
    run.kills.triceratops = 1;
    const wantNodes = opts.nodes ?? (tier === 'dawn' ? 3 : 2);
    for (let i = 1; i <= Math.min(3, wantNodes); i += 1) run.nodes.push(nodeId(character, i as ChapterId));
    for (const a of CONTENT.archives.slice(0, opts.archives ?? 7)) run.archives.push(a.id);
    for (const l of CONTENT.logs.slice(0, opts.logs ?? 2)) run.logs.push(l.id);
    for (const id of NPC_IDS) {
      run.npcs[id] = { status: id === 'ahai' ? 'rescued' : 'rescued', met: true };
    }
    const q1 = CONTENT.sideQuests.find((q) => q.id === 'sq-ch1-01');
    const q2 = CONTENT.sideQuests.find((q) => q.id === 'sq-ch2-01');
    const q3 = CONTENT.sideQuests.find((q) => q.id === 'sq-ch3-01');
    for (const q of [q1, q2, q3]) if (q) run.sideQuests[q.id] = { status: 'done', step: q.steps.length, acceptedAt: 10, finishedAt: 100 };
    this.run = run;
    this.showEndingForRun(run);
    return true;
  }

  private debugShowGameOver(character: CharacterId = 'grant', reason = 'debug'): boolean {
    this.stopEngine();
    this.ui?.stopGame();
    const run = Eco.createRun(character, 'hardcore', { chapter: 2 });
    run.mainStep = 3;
    run.phase = 'night';
    run.timeSec = 640;
    run.totalKills = 4;
    run.kills.raptor = 2;
    run.archives.push('ch1-1', 'ch1-2', 'ch2-1');
    run.npcs.zhou = { status: 'rescued', met: true };
    run.sideQuests['sq-ch1-01'] = { status: 'done', step: 3, acceptedAt: 10, finishedAt: 100 };
    this.showGameOverForRun(run, reason);
    return true;
  }
}

interface DebugStartOptions {
  difficulty?: Difficulty;
  chapter?: ChapterId;
  phase?: TimePhase;
  mainStep?: number;
  x?: number;
  y?: number;
  godMode?: boolean;
  flags?: Record<string, boolean | number | string>;
}

const WEAPON_LABEL: Record<string, string> = {
  pistol: '9mm 手枪', shotgun: '泵动霰弹枪', rifle: '狩猎步枪', tranq: '麻醉枪', flare: '信号枪', stun: '电击器',
};

const app = new App();
void app.init();

export { app };
