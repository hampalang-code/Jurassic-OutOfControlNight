/**
 * Headless engine simulation: runs the real GameEngine + real content/maps (ch1) with
 * mocked renderer/audio/UI so gameplay logic can be verified without a browser.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { GameEngine, type EngineHost } from '../../src/v2/game/engine';
import { CONTENT } from '../../src/v2/content';
import { MAPS } from '../../src/v2/world/maps';
import * as Eco from '../../src/v2/game/economy';
import { InputManager } from '../../src/v2/core/input';
import type { MetaSave, RunSave } from '../../src/v2/game/types';

type FrameCb = (ts: number) => void;
let frameCb: FrameCb | null = null;
let now = 0;
beforeAll(() => {
  const w: any = {
    addEventListener() {}, removeEventListener() {},
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
  };
  (globalThis as any).window = w;
  (globalThis as any).location = { search: '' };
  (globalThis as any).requestAnimationFrame = (cb: FrameCb) => { frameCb = cb; return 1; };
  (globalThis as any).cancelAnimationFrame = () => { frameCb = null; };
});

interface Harness {
  engine: GameEngine;
  run: RunSave;
  events: string[];
  host: EngineHost;
  step: (ms?: number) => void;
  archives: string[];
  dialogues: any[];
  getBaseModel: () => any;
}

function makeHarness(character: 'grant' | 'sattler' | 'malcolm' | 'muldoon' = 'grant', opts: { chapter?: 1 | 2 | 3; mainStep?: number; difficulty?: 'survival' | 'hardcore' } = {}): Harness {
  const meta: MetaSave = {
    version: 2,
    endings: { grant: { dawn: false, survivor: false }, sattler: { dawn: false, survivor: false }, malcolm: { dawn: false, survivor: false }, muldoon: { dawn: false, survivor: false } },
    codex: { archives: [], logs: [], npcs: [], endingsSeen: [] },
    settings: { volume: 0.8, muted: false, voiceEnabled: true, aimAssist: true }, updatedAt: 0,
  };
  const events: string[] = [];
  const archives: string[] = [];
  const dialogues: any[] = [];
  let baseModel: any = null;
  const audio: any = {
    unlock: async () => {}, setMuted() {}, setVolume() {}, getMuted: () => false, getVolume: () => 0.8,
    setMusic: (m: string) => events.push(`music:${m}`), setRain: (r: number) => events.push(`rain:${r.toFixed(2)}`),
    playSfx: (n: string) => events.push(`sfx:${n}`), stopAll() {}, setVoiceEnabled() {}, getVoiceEnabled: () => true,
    preloadVoice: async () => {}, playVoice: (k: string) => { events.push(`voice:${k}`); return true; }, stopVoice() {},
    isVoicePlaying: () => false, getVoiceKey: () => null, setVoiceListener() {}, voiceSupported: () => true,
  };
  const ui: any = {
    modal: 'none', setHud() {}, toast() {}, startGame() { events.push('ui:startGame'); }, stopGame() { events.push('ui:stopGame'); },
    getModal() { return this.modal; }, setImages() {}, setSettings() {}, setVoicePlaying() {},
    showDialogue: async (d: any) => { dialogues.push(d); return { skipped: false, choiceId: d.choices ? 'accept' : null }; },
    showTitle() {}, showSelect() {}, showPause() {}, hidePause() {}, showBase(m: any) { baseModel = m; events.push('base:show'); }, updateBase(m: any) { baseModel = m; }, hideBase() { events.push('base:hide'); },
    showArchive() { events.push('archive:show'); }, hideArchive() {}, showEnding() {}, showGameOver() {}, showPrologue: async () => {}, showChapterCard: async () => {},
    hidePrologue() {}, hideChapterCard() {}, updatePause() {}, destroy() {},
  };
  const renderer: any = {
    setMap() {}, render() {}, shake() {}, flashScreen() {}, screenToWorld: () => ({ x: 100, y: 100 }),
    worldToScreen: () => ({ x: 0, y: 0 }), dispose() {}, canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1440, height: 900 }) },
  };
  const run = Eco.createRun(character, opts.difficulty ?? 'survival', { chapter: opts.chapter ?? 1 });
  run.player.flashlightOn = true;
  if (opts.mainStep) run.mainStep = opts.mainStep;
  const host: EngineHost = {
    content: CONTENT, maps: MAPS, audio, ui,
    input: new InputManager(null),
    getMeta: () => meta, getSettings: () => meta.settings,
    saveRun: (r: RunSave, cp) => { events.push(`save:${cp}`); },
    unlockCodex: (kind: string, id: string) => { events.push(`codex:${kind}:${id}`); }, portraitUrl: () => '',
    openArchive: async (id: string) => { archives.push(id); events.push(`archive:${id}`); },
    onChapterComplete: (r, ch) => { events.push(`chapterComplete:${ch}`); },
    onEnding: () => { events.push('ending'); },
    onRunFailed: (r, reason) => { events.push(`failed:${reason}`); },
  };
  const engine = new GameEngine(host, renderer, run);
  const step = (ms = 50): void => {
    now += ms;
    const cb = frameCb;
    frameCb = null;
    if (cb) cb(now);
  };
  return { engine, run, events, host, step, archives, dialogues, getBaseModel: () => baseModel };
}

function advance(h: Harness, seconds: number, dtMs = 50): void {
  const n = Math.ceil((seconds * 1000) / dtMs);
  for (let i = 0; i < n; i += 1) h.step(dtMs);
}

describe('v2 engine headless smoke (ch1)', () => {
  it('starts, moves, interacts with main flow and reaches night', async () => {
    const h = makeHarness('grant');
    h.engine.start();
    advance(h, 0.5);
    const s0 = h.engine.getDebugState();
    expect(s0.chapter).toBe(1);
    expect(s0.dinos.length).toBeGreaterThan(0);
    // teleport to ranger radio and interact
    const radio = MAPS.ch1.interactables.find((i) => i.id === 'main:1:ranger-radio')!;
    h.engine.debugTeleport(radio.x, radio.y + 30);
    advance(h, 0.2);
    const ok1 = await h.engine.debugInteract('main:1:ranger-radio');
    expect(ok1).toBe(true);
    expect(h.engine.getDebugState().mainStep).toBe(2);
    // paddock trigger -> night + T-Rex active
    const pad = MAPS.ch1.interactables.find((i) => i.id === 'main:1:paddock')!;
    h.engine.debugTeleport(pad.x, pad.y + 30);
    advance(h, 0.2);
    const ok2 = await h.engine.debugInteract('main:1:paddock');
    expect(ok2).toBe(true);
    const s2 = h.engine.getDebugState();
    expect(s2.phase).toBe('night');
    expect(s2.mainStep).toBe(3);
    const trex = s2.dinos.find((d) => d.species === 'trex');
    expect(trex).toBeTruthy();
    expect(trex?.dead).toBe(false);
    // breaker -> power on
    const br = MAPS.ch1.interactables.find((i) => i.id === 'main:1:breaker')!;
    h.engine.debugTeleport(br.x, br.y + 30);
    advance(h, 0.2);
    expect(await h.engine.debugInteract('main:1:breaker')).toBe(true);
    expect(h.engine.getDebugState().mainStep).toBe(4);
    expect(h.engine.getDebugState().flags.powerOn).toBe(true);
    // exit -> chapterComplete after outro radio (may take time; radio queue with voice timings)
    const ex = MAPS.ch1.interactables.find((i) => i.id === 'main:1:exit')!;
    h.engine.debugTeleport(ex.x, ex.y + 30);
    advance(h, 0.2);
    expect(await h.engine.debugInteract('main:1:exit')).toBe(true);
    expect(h.engine.getDebugState().pendingChapterEnd).toBe(1);
    // step long enough for outro radio + end delay (voice fallback timings)
    advance(h, 100, 50);
    expect(h.events.some((e) => e.startsWith('chapterComplete:1'))).toBe(true);
  });

  it('kills a raptor with debug damage and records stats', () => {
    const h = makeHarness('muldoon');
    h.engine.start();
    advance(h, 0.3);
    const raptor = h.engine.getDebugState().dinos.find((d) => d.species === 'raptor');
    expect(raptor).toBeTruthy();
    if (!raptor) return;
    h.engine.setGodMode(true);
    h.engine.debugDamageDino(raptor.id, 9999);
    const s = h.engine.getDebugState();
    expect(s.totalKills).toBeGreaterThanOrEqual(1);
    expect(s.kills.raptor).toBeGreaterThanOrEqual(1);
  });

  it('supports death/revive in survival and failure in hardcore', () => {
    const h = makeHarness('sattler');
    h.engine.start();
    advance(h, 0.3);
    h.engine.debugKillPlayer();
    advance(h, 0.2);
    const s = h.engine.getDebugState();
    expect(s.syringes).toBe(1);
    expect(s.player.hp).toBeGreaterThan(0);
    expect(h.events.some((e) => e.startsWith('failed:'))).toBe(false);
    const h2 = makeHarness('grant', { difficulty: 'hardcore' });
    h2.engine.start();
    advance(h2, 0.3);
    h2.engine.debugKillPlayer();
    advance(h2, 0.2);
    expect(h2.events.some((e) => e.startsWith('failed:'))).toBe(true);
  });

  it('fires the pistol with touch-aim, reloads and kills a spawned raptor', () => {
    const h = makeHarness('grant');
    h.engine.start();
    advance(h, 0.3);
    h.engine.setGodMode(true);
    const pos = h.engine.getDebugState().player;
    h.engine.debugSpawnDino('raptor', pos.x + 90, pos.y, 'hunt');
    h.engine.touchAim(1, 0, true);
    advance(h, 7, 50);
    h.engine.touchAim(0, 0, false);
    const s = h.engine.getDebugState();
    expect(s.stats.shotsFired).toBeGreaterThan(0);
    expect(s.totalKills).toBeGreaterThanOrEqual(1);
    expect(h.events.some((e) => e === 'sfx:gun_pistol')).toBe(true);
    expect(h.events.some((e) => e === 'sfx:reload')).toBe(true);
    expect(h.events.some((e) => e === 'sfx:hit_flesh' || e === 'sfx:dino_hurt' || e === 'sfx:dino_death')).toBe(true);
  });

  it('picks up a wild weapon cache and switches to it', () => {
    const h = makeHarness('grant');
    h.engine.start();
    advance(h, 0.2);
    const cache = MAPS.ch1.caches.find((c) => c.kind === 'weapon' && c.weapon === 'shotgun')!;
    h.engine.debugTeleport(cache.x, cache.y + 20);
    advance(h, 0.2);
    return h.engine.debugInteract(`cache:${cache.id}`).then((ok) => {
      expect(ok).toBe(true);
      const s = h.engine.getDebugState();
      expect(JSON.stringify(s.weapons)).toContain('shotgun');
      expect(s.player.weapon).toBe('shotgun');
      expect(h.events.some((e) => e === 'sfx:pickup_weapon')).toBe(true);
    });
  });

  it('opens an archive and a personal node', async () => {
    const h = makeHarness('grant');
    h.engine.start();
    advance(h, 0.2);
    const arc = MAPS.ch1.interactables.find((i) => i.id === 'archive:ch1-1')!;
    h.engine.debugTeleport(arc.x, arc.y + 20);
    advance(h, 0.2);
    expect(await h.engine.debugInteract('archive:ch1-1')).toBe(true);
    expect(h.archives).toContain('ch1-1');
    expect(h.engine.getDebugState().archives).toContain('ch1-1');
    expect(h.events.some((e) => e === 'codex:archive:ch1-1')).toBe(true);
    expect(h.events.includes('save:safehouse')).toBe(true);
    const node = MAPS.ch1.interactables.find((i) => i.id === 'node:grant:1')!;
    h.engine.debugTeleport(node.x, node.y + 20);
    advance(h, 0.2);
    expect(await h.engine.debugInteract('node:grant:1')).toBe(true);
    const s = h.engine.getDebugState();
    expect(s.nodes).toContain('node:grant:1');
    expect(h.dialogues.length).toBeGreaterThanOrEqual(1);
    expect(h.events.some((e) => e === 'sfx:personal_done')).toBe(true);
  });

  it('offers, accepts and completes a side quest via NPC + quest targets', async () => {
    const h = makeHarness('grant');
    h.engine.start();
    advance(h, 0.2);
    const npc = MAPS.ch1.npcs.find((n) => n.id === 'zhou')!;
    h.engine.debugTeleport(npc.x, npc.y + 20);
    advance(h, 0.2);
    expect(await h.engine.debugInteract('npc:zhou')).toBe(true);
    let s = h.engine.getDebugState();
    expect(s.sideQuests['sq-ch1-01']?.status).toBe('active');
    expect(h.dialogues.some((d) => !!d.choices)).toBe(true);
    // interact both fence points
    for (const id of ['sq:ch1-01:a', 'sq:ch1-01:b']) {
      const it = MAPS.ch1.interactables.find((x) => x.id === id)!;
      h.engine.debugTeleport(it.x, it.y + 20);
      advance(h, 0.2);
      expect(await h.engine.debugInteract(id)).toBe(true);
    }
    s = h.engine.getDebugState();
    expect(s.sideQuests['sq-ch1-01']?.status).toBe('active');
    expect(s.sideQuests['sq-ch1-01']?.step).toBe(2);
    h.engine.debugTeleport(npc.x, npc.y + 20);
    advance(h, 0.2);
    expect(await h.engine.debugInteract('npc:zhou')).toBe(true);
    s = h.engine.getDebugState();
    expect(s.sideQuests['sq-ch1-01']?.status).toBe('done');
    expect(s.npcs.zhou?.status).toBe('rescued');
    expect(h.events.some((e) => e === 'sfx:quest')).toBe(true);
    expect(s.stats.sideQuestsDone).toBeGreaterThanOrEqual(1);
  });

  it('crafts, upgrades, rests and resupplies at a safehouse', async () => {
    const h = makeHarness('grant');
    h.engine.start();
    advance(h, 0.2);
    const sh = MAPS.ch1.safehouses[0];
    h.engine.debugTeleport(sh.doorX ?? sh.x, (sh.doorY ?? sh.y) + 10);
    advance(h, 0.2);
    expect(await h.engine.debugInteract(`safehouse:${sh.id}`)).toBe(true);
    let base = h.getBaseModel();
    expect(base).toBeTruthy();
    expect(base.upgrades.length).toBe(7);
    expect(base.recipes.length).toBe(7);
    // crafting before workbench should fail
    h.engine.handleBaseActionPublic({ type: 'craft', recipeId: 'recipe:medkit' });
    expect(h.run.inventory.medkit).toBe(1);
    // upgrade workbench L1 with granted materials
    h.engine.debugGrantMaterial('metal', 12);
    h.engine.debugGrantMaterial('wood', 8);
    h.engine.debugGrantMaterial('electronics', 8);
    h.engine.debugGrantMaterial('cloth', 8);
    h.engine.debugGrantMaterial('chemicals', 8);
    h.engine.handleBaseActionPublic({ type: 'upgrade', upgradeId: 'workbench' });
    base = h.getBaseModel();
    expect(base.actions.workbenchLevel).toBe(1);
    // craft medkit
    h.engine.handleBaseActionPublic({ type: 'craft', recipeId: 'recipe:medkit' });
    expect(h.run.inventory.medkit).toBe(2);
    // rest needs bed L1; upgrade bed
    h.engine.handleBaseActionPublic({ type: 'upgrade', upgradeId: 'bed' });
    h.run.player.hp = 40;
    h.engine.handleBaseActionPublic({ type: 'rest' });
    expect(h.run.player.hp).toBeGreaterThan(40);
    // resupply once
    h.engine.handleBaseActionPublic({ type: 'resupply' });
    base = h.getBaseModel();
    expect(base.actions.canResupply).toBe(false);
    expect(h.events.some((e) => e === 'sfx:upgrade')).toBe(true);
    expect(h.events.some((e) => e === 'sfx:craft')).toBe(true);
    expect(h.events.some((e) => e === 'sfx:supply_drop')).toBe(true);
    // close base
    h.engine.handleBaseActionPublic({ type: 'close' });
    expect(h.engine.getDebugState().baseOpen).toBe(false);
    expect(h.events.some((e) => e === 'base:hide')).toBe(true);
  });

  it('triggers a dynamic event and expires it safely', async () => {
    const h = makeHarness('grant');
    h.engine.start();
    advance(h, 0.2);
    expect(h.engine.debugTriggerEvent('ev-ch1-radio-signal')).toBe(true);
    let s = h.engine.getDebugState();
    expect(s.events.active).toBe('ev-ch1-radio-signal');
    advance(h, 80, 50);
    s = h.engine.getDebugState();
    expect(s.events.active).toBeFalsy();
    // camp attack keeps base intact
    const base = h.run.bases['ch1-ranger'];
    expect(base).toBeTruthy();
  });

  it('T-Rex can be killed by focused rifle fire and drops supplies', () => {
    const h = makeHarness('muldoon');
    h.engine.start();
    advance(h, 0.2);
    h.engine.setGodMode(true);
    h.engine.debugSetPhase('night');
    advance(h, 0.2);
    const pos = h.engine.getDebugState().player;
    Eco.addAmmo(h.run, 'ammo_rifle', 18);
    const id = h.engine.debugSpawnDino('trex', pos.x + 170, pos.y, 'boss');
    expect(id).toBeTruthy();
    h.engine.touchAim(1, 0, true);
    advance(h, 28, 50);
    h.engine.touchAim(0, 0, false);
    const s = h.engine.getDebugState();
    expect(s.trexKilled).toBe(true);
    expect(s.kills.trex).toBeGreaterThanOrEqual(1);
    expect(s.dinos.find((d) => d.id === id)?.dead).toBe(true);
    expect(h.events.some((e) => e === 'sfx:dino_death')).toBe(true);
    expect(h.events.some((e) => e === 'sfx:roar_trex')).toBe(true);
  });

  it('a hunting raptor deals real damage and survival death consumes a syringe', () => {
    const h = makeHarness('grant');
    h.engine.start();
    advance(h, 0.2);
    const pos = h.engine.getDebugState().player;
    h.engine.debugSpawnDino('raptor', pos.x + 90, pos.y, 'hunt');
    advance(h, 4, 50);
    let s = h.engine.getDebugState();
    expect(s.player.hp).toBeLessThan(100);
    advance(h, 30, 50);
    s = h.engine.getDebugState();
    expect(s.player.hp).toBeGreaterThan(0);
    expect(s.stats.deaths + s.syringes).toBeGreaterThanOrEqual(1);
    expect(h.events.some((e) => e === 'sfx:hurt')).toBe(true);
    expect(h.events.some((e) => e === 'sfx:heartbeat')).toBe(true);
  });

  it('ending tier requires all three personal nodes', () => {
    const h = makeHarness('sattler');
    h.engine.start();
    advance(h, 0.1);
    expect(Eco.endingTier(h.run)).toBe('survivor');
    h.run.nodes.push('node:sattler:1', 'node:sattler:2');
    expect(Eco.endingTier(h.run)).toBe('survivor');
    h.run.nodes.push('node:sattler:3');
    expect(Eco.endingTier(h.run)).toBe('dawn');
  });
});

describe('v2 engine headless smoke (ch2/ch3/main flow)', () => {
  it('ch2 main flow: lobby -> power -> terminal -> exit triggers chapter complete', async () => {
    const h = makeHarness('grant', { chapter: 2 });
    h.engine.start();
    advance(h, 0.3);
    const map = MAPS.ch2;
    for (const [id, expectedStep] of [['main:2:lobby', 2], ['main:2:power', 3], ['main:2:terminal', 4]] as const) {
      const it = map.interactables.find((i) => i.id === id)!;
      h.engine.debugTeleport(it.x, it.y + 24);
      advance(h, 0.2);
      expect(await h.engine.debugInteract(id)).toBe(true);
      expect(h.engine.getDebugState().mainStep).toBe(expectedStep);
    }
    expect(h.engine.getDebugState().flags.powerOn).toBe(true);
    const ex = map.interactables.find((i) => i.id === 'main:2:exit')!;
    h.engine.debugTeleport(ex.x, ex.y + 24);
    advance(h, 0.2);
    expect(await h.engine.debugInteract('main:2:exit')).toBe(true);
    advance(h, 100, 50);
    expect(h.events.some((e) => e.startsWith('chapterComplete:2'))).toBe(true);
  });

  it('ch3 main flow: lure -> breaker -> console(dawn+brawl) -> gate -> boat triggers ending', async () => {
    const h = makeHarness('muldoon', { chapter: 3 });
    h.engine.start();
    advance(h, 0.3);
    const map = MAPS.ch3;
    expect(h.engine.getDebugState().phase).toBe('predawn');
    for (const [id, expectedStep] of [['main:3:lure', 2], ['main:3:breaker', 3], ['main:3:console', 4]] as const) {
      const it = map.interactables.find((i) => i.id === id)!;
      h.engine.debugTeleport(it.x, it.y + 24);
      advance(h, 0.2);
      expect(await h.engine.debugInteract(id)).toBe(true);
      expect(h.engine.getDebugState().mainStep).toBe(expectedStep);
    }
    let s = h.engine.getDebugState();
    expect(s.phase).toBe('dawn');
    expect(s.flags.lureOn).toBe(true);
    expect(s.dinos.some((d) => d.species === 'trex' && !d.dead)).toBe(true);
    for (const [id, expectedStep] of [['main:3:gate', 5], ['main:3:boat', 6]] as const) {
      const it = map.interactables.find((i) => i.id === id)!;
      h.engine.debugTeleport(it.x, it.y + 24);
      advance(h, 0.2);
      expect(await h.engine.debugInteract(id)).toBe(true);
      expect(h.engine.getDebugState().mainStep).toBe(expectedStep);
    }
    advance(h, 100, 50);
    expect(h.events.some((e) => e === 'ending')).toBe(true);
  });

  it('ch3 radio-auto side quest is offered at chapter start and completes via evidence targets', async () => {
    const h = makeHarness('grant', { chapter: 3 });
    h.engine.start();
    advance(h, 0.3);
    let s = h.engine.getDebugState();
    expect(s.sideQuests['sq-ch3-03']?.status).toBe('active');
    for (const id of ['sq:ch3-03:core', 'sq:ch3-03:uplink', 'sq:ch3-03:antenna']) {
      const it = MAPS.ch3.interactables.find((x) => x.id === id)!;
      h.engine.debugTeleport(it.x, it.y + 20);
      advance(h, 0.2);
      expect(await h.engine.debugInteract(id)).toBe(true);
    }
    s = h.engine.getDebugState();
    expect(s.sideQuests['sq-ch3-03']?.status).toBe('done');
    expect(h.run.materials.electronics).toBeGreaterThanOrEqual(4);
    expect(h.run.inventory.medkit).toBeGreaterThanOrEqual(1);
  });
});

describe('v2 engine systems: all side quests, events, base, models', () => {
  it('all 9 side quests can be accepted and completed on their chapters; rescue NPCs resolve', () => {
    for (const ch of [1, 2, 3] as const) {
      const h = makeHarness('grant', { chapter: ch });
      h.engine.start();
      advance(h, 0.2);
      const qids = CONTENT.sideQuests.filter((q) => q.chapter === ch).map((q) => q.id);
      expect(qids.length).toBe(3);
      for (const qid of qids) {
        if (qid === 'sq-ch3-03') {
          // radio-auto quest is already active at chapter start
          expect(h.engine.getDebugState().sideQuests[qid]?.status).toBe('active');
        } else {
          expect(h.engine.debugAcceptQuest(qid)).toBe(true);
        }
        expect(h.engine.debugCompleteQuest(qid), `complete ${qid}`).toBe(true);
        expect(h.engine.getDebugState().sideQuests[qid]?.status).toBe('done');
      }
      const s = h.engine.getDebugState();
      if (ch === 1) {
        expect(s.npcs.zhou?.status).toBe('rescued');
        expect(s.npcs.xiaoman?.status).toBe('rescued');
      }
      if (ch === 2) expect(s.npcs.linlan?.status).toBe('rescued');
      if (ch === 3) expect(s.npcs.ahai?.status).toBe('rescued');
      // pause model built from live state
      const pm = h.engine.buildPauseModelPublic();
      expect(pm.map.width).toBeGreaterThan(4000);
      expect(pm.quests.done.length).toBe(3);
      expect(pm.inventory.weapons.length).toBeGreaterThanOrEqual(1);
      expect(pm.help.controls.length).toBeGreaterThan(5);
      expect(pm.codex.archives.length).toBe(9);
      expect(pm.codex.endings.length).toBe(8);
    }
  });

  it('ch2 camp_attack is safe: base intact; resupply may be lost only without barricade', () => {
    const h = makeHarness('grant', { chapter: 2 });
    h.engine.start();
    advance(h, 0.2);
    h.engine.setGodMode(true);
    h.engine.debugTeleport(MAPS.ch2.entry.x, MAPS.ch2.entry.y);
    advance(h, 0.2);
    expect(h.engine.debugTriggerEvent('ev-ch2-camp-attack')).toBe(true);
    expect(h.engine.getDebugState().events.active).toBe('ev-ch2-camp-attack');
    advance(h, 50, 50);
    const s = h.engine.getDebugState();
    expect(s.events.active).toBeFalsy();
    const base = h.run.bases['ch2-lobby'];
    expect(base).toBeTruthy();
    expect(base.upgrades).toEqual({});
    // no barricade => current phase resupply allowance is consumed, base intact
    expect(Eco.isResupplied(h.run, 'ch2-lobby')).toBe(true);
    expect(Eco.baseUpgradeLevel(h.run, 'ch2-lobby', 'barricade')).toBe(0);
  });

  it('bed L2 allows waiting to dusk in ch1; T-Rex stays inactive until the storm trigger', async () => {
    const h = makeHarness('grant');
    h.engine.start();
    advance(h, 0.2);
    const sh = MAPS.ch1.safehouses[0];
    h.engine.debugTeleport(sh.doorX ?? sh.x, (sh.doorY ?? sh.y) + 10);
    advance(h, 0.2);
    await h.engine.debugInteract(`safehouse:${sh.id}`);
    h.engine.debugGrantMaterial('metal', 10);
    h.engine.debugGrantMaterial('wood', 10);
    h.engine.debugGrantMaterial('electronics', 10);
    h.engine.debugGrantMaterial('cloth', 10);
    h.engine.handleBaseActionPublic({ type: 'upgrade', upgradeId: 'bed' });
    h.engine.handleBaseActionPublic({ type: 'upgrade', upgradeId: 'bed' });
    const wait = h.getBaseModel().actions.waitOptions;
    expect(wait.length).toBeGreaterThanOrEqual(1);
    expect(wait[0].available).toBe(true);
    h.engine.handleBaseActionPublic({ type: 'wait', to: 'dusk' });
    expect(h.engine.getDebugState().phase).toBe('dusk');
    expect(h.engine.getDebugState().dinos.some((d) => d.species === 'trex' && !d.dead)).toBe(false);
    h.engine.handleBaseActionPublic({ type: 'close' });
  });

  it('live electric fences shock the player once power is on', () => {
    const h = makeHarness('grant');
    h.engine.start();
    advance(h, 0.2);
    h.run.flags.powerOn = true;
    const fence = MAPS.ch1.obstacles.find((o) => o.kind === 'fence' && (o.tag ?? '').includes('electric'));
    expect(fence).toBeTruthy();
    if (!fence) return;
    h.engine.debugTeleport(fence.x + fence.w / 2, fence.y + fence.h + 22);
    h.run.flags.powerOn = true;
    advance(h, 0.6, 50);
    const s = h.engine.getDebugState();
    expect(s.player.hp).toBeLessThan(100);
    expect(h.events.some((e) => e === 'sfx:zap')).toBe(true);
  });
});

describe('v2 engine T-Rex chase on real maps', () => {
  for (const ch of [1, 2, 3] as const) {
    it(`ch${ch}: map T-Rex activates and closes distance when aggroed`, () => {
      const h = makeHarness('grant', { chapter: ch });
      h.engine.start();
      advance(h, 0.3);
      h.engine.setGodMode(true);
      if (ch === 1) h.engine.debugSetPhase('night');
      if (ch === 3) h.engine.debugSetPhase('dawn');
      advance(h, 0.5);
      const map = MAPS[`ch${ch}` as 'ch1' | 'ch2' | 'ch3'];
      const trexSpawn = map.spawns.find((s) => s.species === 'trex' && s.behavior === 'boss');
      expect(trexSpawn).toBeTruthy();
      if (!trexSpawn) return;
      // Put the player on a walkable point roughly 520 units away from the T-Rex's lair.
      const arena = map.anchors?.['arena'] ?? map.anchors?.['paddock'] ?? map.anchors?.['courtyard'] ?? { x: map.width * 0.5, y: map.height * 0.5 };
      const px = Math.max(80, Math.min(map.width - 80, arena.x - 380));
      const py = Math.max(80, Math.min(map.height - 80, arena.y + 60));
      h.engine.debugTeleport(px, py);
      advance(h, 0.3);
      const before = h.engine.getDebugState();
      const trexBefore = before.dinos.find((d) => d.species === 'trex' && !d.dead);
      expect(trexBefore).toBeTruthy();
      if (!trexBefore) return;
      h.engine.debugSetDinoAggro(trexBefore.id, true);
      advance(h, 9, 50);
      const after = h.engine.getDebugState();
      const trexAfter = after.dinos.find((d) => d.id === trexBefore.id);
      expect(trexAfter).toBeTruthy();
      if (!trexAfter) return;
      const d0 = Math.hypot(trexBefore.x - px, trexBefore.y - py);
      const d1 = Math.hypot(trexAfter.x - after.player.x, trexAfter.y - after.player.y);
      expect(d1, `T-Rex distance ${d0.toFixed(0)} -> ${d1.toFixed(0)}`).toBeLessThan(d0);
      expect(h.events.some((e) => e === 'sfx:roar_trex')).toBe(true);
      expect(after.danger?.chasing || after.dinos.some((d) => d.species === 'trex' && d.aggro > 0)).toBeTruthy();
    });
  }
});

describe('v2 engine pathfinding regression', () => {
  it('T-Rex routes around the paddock fence through the gap instead of getting stuck', () => {
    const h = makeHarness('grant');
    h.engine.start();
    advance(h, 0.2);
    h.engine.setGodMode(true);
    h.engine.debugSetPhase('night');
    advance(h, 0.3);
    // south of the paddock fence, directly in front of the T-Rex spawn
    h.engine.debugTeleport(2365, 1210);
    advance(h, 0.3);
    const trex = h.engine.getDebugState().dinos.find((d) => d.species === 'trex');
    expect(trex).toBeTruthy();
    if (!trex) return;
    h.engine.debugSetDinoAggro(trex.id, true);
    let crossed = false;
    for (let i = 0; i < 26; i += 1) {
      advance(h, 1, 50);
      const s = h.engine.getDebugState();
      const t = s.dinos.find((d) => d.id === trex.id);
      if (t && t.y > 1090 && t.x > 2600) crossed = true;
      if (t && Math.hypot(t.x - s.player.x, t.y - s.player.y) < 170) break;
    }
    const s = h.engine.getDebugState();
    const t = s.dinos.find((d) => d.id === trex.id)!;
    const d = Math.hypot(t.x - s.player.x, t.y - s.player.y);
    expect(crossed || d < 190, `trex at ${t.x.toFixed(0)},${t.y.toFixed(0)} dist ${d.toFixed(0)}`).toBe(true);
    expect(d).toBeLessThan(230);
    expect(s.stats.damageTaken + s.player.hp).toBeGreaterThan(0);
  });

  it('shooting an explosive barrel damages and stuns a nearby T-Rex', () => {
    const h = makeHarness('grant');
    h.engine.start();
    advance(h, 0.2);
    h.engine.setGodMode(true);
    // barrel at (2520,1420) in ch1
    h.engine.debugTeleport(2400, 1420);
    advance(h, 0.2);
    const tid = h.engine.debugSpawnDino('trex', 2720, 1420, 'boss');
    expect(tid).toBeTruthy();
    advance(h, 0.2);
    h.engine.touchAim(1, 0, true);
    advance(h, 3.5, 50);
    h.engine.touchAim(0, 0, false);
    const s = h.engine.getDebugState();
    const t = s.dinos.find((d) => d.id === tid);
    expect(t).toBeTruthy();
    expect(t!.hp).toBeLessThan(2600);
    expect(h.events.some((e) => e === 'sfx:explosion')).toBe(true);
  });
})
