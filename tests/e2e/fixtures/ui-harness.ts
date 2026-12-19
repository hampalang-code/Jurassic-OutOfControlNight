/**
 * QA-only UI harness: mounts the real DOM UI (src/ui) with mock hooks so title/select/
 * cards/dialogue/HUD/pause/ending/orientation flows can be exercised independently of the
 * engine. Lives under tests/e2e/fixtures (never part of the game build).
 */
import { createGameUI } from '../../../src/ui/index';
import {
  ARCHIVES,
  CHAPTER_COPY,
  ENDINGS,
  PERSONAL_NODES,
  PROLOGUE_COPY,
  RADIO,
} from '../../../src/content';
import type {
  CharacterId,
  ChapterId,
  EndingTier,
  EndingUnlockState,
} from '../../../src/game/types';
import type {
  EndingData,
  HudState,
  PauseData,
  SelectData,
  SlotInfo,
  TitleData,
} from '../../../src/ui/contract';

const root = document.getElementById('ui-root') as HTMLElement;
const calls: string[] = [];
let muted = false;
let volume = 0.7;
let lastCharacter: CharacterId | undefined;
let current: 'title' | 'select' | 'chapter' | 'game' | 'ending' | 'none' = 'none';

const endings: Record<CharacterId, EndingUnlockState> = {
  grant: { dawn: false, survivor: false },
  sattler: { dawn: false, survivor: false },
  malcolm: { dawn: false, survivor: false },
  muldoon: { dawn: false, survivor: false },
};
const slotExists: Record<CharacterId, boolean> = { grant: false, sattler: false, malcolm: false, muldoon: false };

const game = {
  character: 'grant' as CharacterId,
  chapter: 1 as ChapterId,
  nodes: [false, false, false] as boolean[],
  archives: [] as string[],
  hp: 100,
  deaths: 0,
  timeMs: 0,
  paused: false,
};

function slotFor(id: CharacterId): SlotInfo {
  const base: SlotInfo = { exists: slotExists[id], endings: endings[id] };
  if (!slotExists[id]) return base;
  return {
    ...base,
    chapter: game.character === id ? game.chapter : 1,
    checkpointLabel: '雨林入口',
    archivesCount: game.character === id ? game.archives.length : 0,
    personalNodes: [...game.nodes],
    updatedAt: Date.now(),
  };
}

function buildSelect(mode: 'new' | 'continue'): SelectData {
  return {
    slots: {
      grant: slotFor('grant'),
      sattler: slotFor('sattler'),
      malcolm: slotFor('malcolm'),
      muldoon: slotFor('muldoon'),
    },
    lastCharacter,
    mode,
    muted,
    volume,
  };
}

function buildHud(): HudState {
  const ch = game.chapter;
  const chapter = CHAPTER_COPY[ch];
  const node = PERSONAL_NODES[game.character][ch - 1];
  return {
    character: game.character,
    chapter: ch,
    chapterTitle: chapter.title,
    hp: game.hp,
    maxHp: 100,
    skillName: '猎食者直觉',
    skillCooldown: 3.2,
    skillMaxCooldown: 12,
    dodgeCooldown: 0,
    objective: '穿过雨林，前往围栏区',
    objectiveDetail: '沿主路向东；留意似鸡龙群、双脊龙与围栏区入口。',
    personalTitle: node.title,
    personalHint: node.hint,
    personalDone: game.nodes[ch - 1],
    waypoint: { angle: 0.6, offscreen: false, distance: 120 },
    interactPrompt: null,
    hidden: false,
    danger: 0.15,
    radio: { speaker: '哈蒙德', text: '谢天谢地，你们还在。维护站在围栏区另一头，先去那里恢复应急电力。' },
    archiveCount: game.archives.length,
    archiveTotal: 9,
    muted,
  };
}

function buildPause(): PauseData {
  return {
    character: game.character,
    chapter: game.chapter,
    archives: [...game.archives],
    archiveDefs: ARCHIVES,
    personalNodes: [...game.nodes],
    personalTitles: PERSONAL_NODES[game.character].map((n) => n.title),
    muted,
    volume,
  };
}

function showTitle(): void {
  current = 'title';
  const hasContinue = !!lastCharacter && slotExists[lastCharacter];
  const data: TitleData = { hasContinue, lastCharacter: lastCharacter, muted, volume };
  ui.showTitle(data);
}

function showSelect(mode: 'new' | 'continue'): void {
  current = 'select';
  ui.showSelect(buildSelect(mode));
}

async function enterGame(): Promise<void> {
  current = 'game';
  game.paused = false;
  ui.showGame(buildHud());
}

async function chapterFlow(): Promise<void> {
  current = 'chapter';
  await ui.showChapterCard({
    kind: 'prologue',
    title: PROLOGUE_COPY.title,
    enTitle: PROLOGUE_COPY.enTitle,
    body: PROLOGUE_COPY.body,
    continueLabel: '进入雨林',
  });
  if (!slotExists[game.character]) slotExists[game.character] = true;
  await ui.showChapterCard({
    kind: 'chapter',
    chapter: 1,
    title: CHAPTER_COPY[1].title,
    enTitle: CHAPTER_COPY[1].enTitle,
    tagline: CHAPTER_COPY[1].tagline,
    location: CHAPTER_COPY[1].location,
    continueLabel: '继续',
  });
  await ui.showDialogue({ lines: RADIO.ch1_intro, variant: 'cutscene', allowSkip: true });
  await enterGame();
}

function showEnding(char: CharacterId, tier: EndingTier): EndingData {
  current = 'ending';
  const ending = ENDINGS.find((e) => e.character === char && e.tier === tier) ?? ENDINGS[0];
  const isNewUnlock = !endings[char][tier];
  endings[char][tier] = true;
  lastCharacter = char;
  slotExists[char] = true;
  const data: EndingData = {
    character: char,
    tier,
    ending,
    personalNodes: tier === 'dawn' ? [true, true, true] : [true, false, true],
    personalTitles: PERSONAL_NODES[char].map((n) => n.title),
    archives: tier === 'dawn' ? ARCHIVES.map((a) => a.id) : ['ch1-1', 'ch2-2'],
    archiveDefs: ARCHIVES,
    totalArchives: 9,
    timeMs: 754000,
    deaths: 2,
    isNewUnlock,
    unlocks: { ...endings[char] },
  };
  ui.showEnding(data);
  return data;
}

const ui = createGameUI(root, {
  onStartNew(character) {
    calls.push(`onStartNew:${character}`);
    game.character = character;
    game.chapter = 1;
    game.nodes = [false, false, false];
    game.archives = [];
    game.hp = 100;
    game.deaths = 0;
    lastCharacter = character;
    slotExists[character] = true;
    void chapterFlow();
  },
  onContinue(character) {
    calls.push(`onContinue:${character}`);
    game.character = character;
    void enterGame();
  },
  onReplay(character) {
    calls.push(`onReplay:${character}`);
    game.character = character;
    game.chapter = 1;
    game.nodes = [false, false, false];
    game.archives = [];
    game.hp = 100;
    game.deaths = 0;
    lastCharacter = character;
    void chapterFlow();
  },
  onOpenSelect(mode) {
    calls.push(`onOpenSelect:${mode}`);
    showSelect(mode);
  },
  onBackToTitle() {
    calls.push('onBackToTitle');
    showTitle();
  },
  onPause() {
    calls.push('onPause');
    game.paused = true;
    ui.showPause(buildPause());
  },
  onResume() {
    calls.push('onResume');
    game.paused = false;
    ui.hidePause();
  },
  onRestartChapter() {
    calls.push('onRestartChapter');
    game.paused = false;
    game.nodes = [false, false, false];
    game.archives = [];
    game.hp = 100;
    ui.hidePause();
    ui.showGame(buildHud());
  },
  onQuitToTitle() {
    calls.push('onQuitToTitle');
    game.paused = false;
    ui.hidePause();
    showTitle();
  },
  onVolumeChange(v) {
    calls.push(`onVolumeChange:${v}`);
    volume = Math.min(1, Math.max(0, v));
  },
  onMuteChange(m) {
    calls.push(`onMuteChange:${m}`);
    muted = m;
  },
  onUiSound(name) {
    calls.push(`onUiSound:${name}`);
  },
  onOrientationBlocked(blocked) {
    calls.push(`onOrientationBlocked:${blocked}`);
  },
});

// initial screen: title with no saves
showTitle();

(window as unknown as { __HARNESS__: unknown }).__HARNESS__ = {
  calls,
  getState: () => ({ current, muted, volume, game: { ...game }, endings: JSON.parse(JSON.stringify(endings)), slotExists: { ...slotExists }, lastCharacter }),
  showTitle,
  showSelect,
  showEnding,
  enterGame,
  setGame(patch: Partial<typeof game>) {
    Object.assign(game, patch);
    if (current === 'game') ui.showGame(buildHud());
  },
  pause() {
    if (current === 'game') {
      game.paused = true;
      ui.showPause(buildPause());
    }
  },
  setHud(patch: Partial<HudState>) {
    if (current === 'game') ui.updateHud({ ...buildHud(), ...patch });
  },
  setArchives(ids: string[]) {
    game.archives = [...ids];
    if (current === 'game') ui.updateHud(buildHud());
  },
  setNodes(nodes: boolean[]) {
    game.nodes = [...nodes];
    if (current === 'game') ui.updateHud(buildHud());
  },
  destroy() {
    ui.destroy();
  },
};
