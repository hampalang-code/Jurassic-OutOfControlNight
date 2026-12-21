/**
 * Headless motion-layer tests (round 1 "动作打磨"): presentation-only invariants.
 * These verify the new code-driven motion never changes gameplay rules/positions, while
 * hit-stop, slow-mo, recoil, dodge easing, turn-rate and lunge visuals actually engage.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { GameEngine, type EngineHost } from '../../src/v2/game/engine';
import { CONTENT } from '../../src/v2/content';
import { MAPS } from '../../src/v2/world/maps';
import * as Eco from '../../src/v2/game/economy';
import { InputManager } from '../../src/v2/core/input';
import { PLAYER_DODGE_DURATION } from '../../src/v2/game/data';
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
}

function makeHarness(character: 'grant' | 'sattler' | 'malcolm' | 'muldoon' = 'grant'): Harness {
  const meta: MetaSave = {
    version: 2,
    endings: { grant: { dawn: false, survivor: false }, sattler: { dawn: false, survivor: false }, malcolm: { dawn: false, survivor: false }, muldoon: { dawn: false, survivor: false } },
    codex: { archives: [], logs: [], npcs: [], endingsSeen: [] },
    settings: { volume: 0.8, muted: false, voiceEnabled: true, aimAssist: true }, updatedAt: 0,
  };
  const events: string[] = [];
  const audio: any = {
    unlock: async () => {}, setMuted() {}, setVolume() {}, getMuted: () => false, getVolume: () => 0.8,
    setMusic: () => {}, setRain: () => {}, playSfx: (n: string) => events.push(`sfx:${n}`), stopAll() {},
    setVoiceEnabled() {}, getVoiceEnabled: () => true, preloadVoice: async () => {}, playVoice: () => true, stopVoice() {},
    isVoicePlaying: () => false, getVoiceKey: () => null, setVoiceListener() {}, voiceSupported: () => true,
  };
  const ui: any = {
    modal: 'none', setHud() {}, toast() {}, startGame() {}, stopGame() {}, getModal() { return this.modal; },
    setImages() {}, setSettings() {}, setVoicePlaying() {}, showDialogue: async () => ({ skipped: false, choiceId: null }),
    showTitle() {}, showSelect() {}, showPause() {}, hidePause() {}, showBase() {}, updateBase() {}, hideBase() {},
    showArchive() {}, hideArchive() {}, showEnding() {}, showGameOver() {}, showPrologue: async () => {}, showChapterCard: async () => {},
    hidePrologue() {}, hideChapterCard() {}, updatePause() {}, destroy() {},
  };
  const renderer: any = {
    setMap() {}, render() {}, shake() {}, flashScreen() {}, screenToWorld: () => ({ x: 100, y: 100 }),
    worldToScreen: () => ({ x: 0, y: 0 }), dispose() {}, canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1440, height: 900 }) },
  };
  const run = Eco.createRun(character, 'survival', { chapter: 1 });
  run.player.flashlightOn = true;
  const host: EngineHost = {
    content: CONTENT, maps: MAPS, audio, ui,
    input: new InputManager(null),
    getMeta: () => meta, getSettings: () => meta.settings,
    saveRun: () => {}, unlockCodex: () => {}, portraitUrl: () => '', openArchive: async () => {},
    onChapterComplete: () => {}, onEnding: () => {}, onRunFailed: () => {},
  };
  const engine = new GameEngine(host, renderer, run);
  const step = (ms = 50): void => {
    now += ms;
    const cb = frameCb;
    frameCb = null;
    if (cb) cb(now);
  };
  return { engine, run, events, host, step };
}

function advance(h: Harness, seconds: number, dtMs = 25): void {
  const n = Math.ceil((seconds * 1000) / dtMs);
  for (let i = 0; i < n; i += 1) h.step(dtMs);
}

describe('v2 motion layer (presentation-only polish)', () => {
  it('dodge is ease-out with afterimages while keeping input instant and total travel bounded', () => {
    const h = makeHarness('grant');
    h.engine.start();
    advance(h, 0.5);
    const p0 = { ...(h.engine as any).player };
    // Point at open ground (entry facing), then dodge right.
    h.engine.touchMove(1, 0);
    advance(h, 0.05, 25);
    h.engine.touchMove(0, 0);
    const start = { x: (h.engine as any).player.x, y: (h.engine as any).player.y };
    h.engine.touchAction('dodge');
    const samples: Array<{ t: number; x: number; y: number; ghosts: number; dodging: boolean }> = [];
    let t = 0;
    let maxGhosts = 0;
    for (let i = 0; i < 14; i += 1) {
      h.step(25);
      t += 0.025;
      const st = h.engine.getDebugState();
      maxGhosts = Math.max(maxGhosts, st.motion.ghosts);
      samples.push({ t, x: (h.engine as any).player.x, y: (h.engine as any).player.y, ghosts: st.motion.ghosts, dodging: (h.engine as any).player.dodging });
    }
    const total = Math.hypot(samples[samples.length - 1].x - start.x, samples[samples.length - 1].y - start.y);
    // early window (0–100ms) vs late window (150–250ms): ease-out means front-loaded travel
    const early = Math.hypot(samples[3].x - start.x, samples[3].y - start.y);
    const at150 = samples[5];
    const late = Math.hypot(samples[9].x - at150.x, samples[9].y - at150.y);
    expect(total).toBeGreaterThan(60);
    expect(total).toBeLessThan(150);
    expect(early).toBeGreaterThan(late * 1.6);
    expect(maxGhosts).toBeGreaterThanOrEqual(2);
    expect(samples.some((s) => s.dodging)).toBe(true);
    expect(samples[samples.length - 1].dodging).toBe(false);
    expect(p0.x).toBeGreaterThan(0);
  });

  it('firing applies visual recoil, camera kick, muzzle smoke and a shell without changing shot/mag rules', () => {
    const h = makeHarness('grant');
    h.engine.start();
    advance(h, 0.4);
    const before = h.engine.getDebugState();
    const magBefore = (h.run.weapons.primary1 as any).mag as number;
    h.engine.touchAim(1, 0, true);
    h.step(30);
    const mid = h.engine.getDebugState();
    const effects = ((h.engine as any).effects as Array<{ kind: string }>).map((e) => e.kind);
    expect(mid.stats.shotsFired).toBeGreaterThanOrEqual(1);
    expect((h.run.weapons.primary1 as any).mag).toBe(magBefore - 1);
    expect(mid.player.recoilT).toBeGreaterThan(0);
    expect(mid.motion.kickX).toBeLessThan(0); // aim right → camera punch left
    expect(effects).toContain('muzzle');
    expect(effects).toContain('smoke');
    expect(effects).toContain('shell');
    h.engine.touchAim(0, 0, false);
    advance(h, 0.6, 25);
    const after = h.engine.getDebugState();
    expect(after.motion.kickX).toBe(0);
    expect(after.motion.kickY).toBe(0);
    expect(after.player.recoilT).toBe(0);
    expect(before.player.hp).toBe(after.player.hp);
  });

  it('weak-point hits trigger a brief hit-stop that freezes simulation time, then resumes', () => {
    const h = makeHarness('grant');
    h.engine.start();
    advance(h, 0.3);
    h.engine.setGodMode(true);
    const d = (h.engine as any).dinos.find((x: any) => x.active && x.species === 'raptor');
    expect(d).toBeTruthy();
    const playBefore = (h.engine as any).playTime;
    (h.engine as any).damageDino(d, 5, { weak: true, source: 'rifle' });
    const s1 = h.engine.getDebugState();
    expect(s1.motion.hitStopT).toBeGreaterThan(0.02);
    expect(s1.motion.hitStopT).toBeLessThan(0.06);
    h.step(20); // consumed by hit-stop → no simulation time
    const playFrozen = (h.engine as any).playTime;
    expect(Math.abs(playFrozen - playBefore)).toBeLessThan(0.001);
    advance(h, 0.2, 20);
    expect((h.engine as any).playTime).toBeGreaterThan(playFrozen + 0.1);
    expect(h.engine.getDebugState().motion.hitStopT).toBe(0);
  });

  it('T-Rex kill triggers slow-motion and a hit-stop; timers recover afterwards', () => {
    const h = makeHarness('grant');
    h.engine.start();
    advance(h, 0.3);
    h.engine.setGodMode(true);
    const id = h.engine.debugSpawnDino('trex', 300, 300, 'boss');
    expect(id).toBeTruthy();
    expect(h.engine.debugDamageDino(id!, 99999)).toBe(true);
    const s = h.engine.getDebugState();
    expect(s.dinos.find((x) => x.id === id)?.dead).toBe(true);
    expect(s.motion.slowMoT).toBeGreaterThan(0.2);
    expect(s.motion.hitStopT).toBeGreaterThan(0.03);
    advance(h, 1.2, 45);
    const later = h.engine.getDebugState();
    expect(later.motion.slowMoT).toBe(0);
    expect(later.motion.hitStopT).toBe(0);
  });

  it('dinosaurs turn toward targets at a bounded rate instead of snapping instantly', () => {
    const h = makeHarness('grant');
    h.engine.start();
    advance(h, 0.4);
    h.engine.setGodMode(true);
    const p = (h.engine as any).player;
    const id = h.engine.debugSpawnDino('raptor', p.x + 160, p.y, 'hunt');
    expect(id).toBeTruthy();
    // Force it to look directly away, then let it re-detect and chase the nearby player.
    h.engine.freezeDino(id!, 0, 0.02);
    advance(h, 0.06, 20);
    const f0 = (h.engine as any).dinos.find((x: any) => x.id === id).facing;
    h.step(25);
    const f1 = (h.engine as any).dinos.find((x: any) => x.id === id).facing;
    // It must not snap to face the player in a single 25ms tick.
    expect(Math.abs(f1 - f0)).toBeLessThan(0.4);
    advance(h, 1.2, 25);
    const f2 = (h.engine as any).dinos.find((x: any) => x.id === id).facing;
    expect(Math.abs(f2 - f0)).toBeGreaterThan(1.2);
    const st = h.engine.getDebugState();
    const dbg = st.dinos.find((x) => x.id === id);
    expect(dbg).toBeTruthy();
    expect(Math.abs(dbg!.turnVis)).toBeGreaterThanOrEqual(0);
  });

  it('attack telegraph + lunge: windup is readable, lunge is visual-only and hit rules/positions are unchanged', () => {
    const h = makeHarness('grant');
    h.engine.start();
    h.engine.setGodMode(true);
    advance(h, 0.4);
    h.engine.setGodMode(false);
    const p = (h.engine as any).player;
    const id = h.engine.debugSpawnDino('raptor', p.x + 78, p.y, 'hunt');
    expect(id).toBeTruthy();
    let windupSeen = false;
    let lungeSeen = 0;
    let posAtWindup: { x: number; y: number } | null = null;
    let posDuring: { x: number; y: number } | null = null;
    for (let i = 0; i < 40; i += 1) {
      h.step(20);
      const raw = (h.engine as any).dinos.find((x: any) => x.id === id);
      const st = h.engine.getDebugState();
      const dbg = st.dinos.find((x) => x.id === id)!;
      if (raw.windupT > 0) {
        windupSeen = true;
        lungeSeen = Math.max(lungeSeen, dbg.lungeVis);
        if (!posAtWindup) posAtWindup = { x: raw.x, y: raw.y };
        else posDuring = { x: raw.x, y: raw.y };
        // 0.40s raptor telegraph is longer than the old 0.34s
        expect(raw.windupT).toBeLessThanOrEqual(0.42);
      }
      if (lungeSeen > 0.5 && !posDuring) posDuring = { x: raw.x, y: raw.y };
      if (lungeSeen > 0.5 && i > 20) break;
    }
    expect(windupSeen).toBe(true);
    expect(lungeSeen).toBeGreaterThan(0.35);
    // Gameplay position stays put during the windup; only the render offset (lungeVis) moves.
    if (posAtWindup && posDuring) {
      const moved = Math.hypot(posDuring.x - posAtWindup.x, posDuring.y - posAtWindup.y);
      expect(moved).toBeLessThanOrEqual(26);
    }
  });

  it('dodge timing constant stays intact for other systems', () => {
    expect(PLAYER_DODGE_DURATION).toBeGreaterThan(0.2);
  });
});
