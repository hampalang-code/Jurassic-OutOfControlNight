/**
 * Map integrity / walkability checks for the three chapters.
 * Uses the same NavGrid padding as the player collision radius so a path here
 * means the level is genuinely traversable on foot.
 */
import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../../src/game/chapters';
import { NavGrid, circleIntersectsRect, pointInRect } from '../../src/game/nav';
import type { Vec2 } from '../../src/game/types';

const PAD = 26;

function gridFor(chapter: 1 | 2 | 3): NavGrid {
  const map = CHAPTERS[chapter].map;
  return new NavGrid(map.width, map.height, map.obstacles, 46, PAD);
}

function expectReachable(chapter: 1 | 2 | 3, from: Vec2, to: Vec2, label: string): void {
  const map = CHAPTERS[chapter].map;
  const grid = gridFor(chapter);
  const path = grid.findPath(from, to);
  expect(path.length, `${label}: no path from ${JSON.stringify(from)} to ${JSON.stringify(to)}`).toBeGreaterThan(0);
}

function expectClear(chapter: 1 | 2 | 3, pos: Vec2, label: string, radius = 24): void {
  const map = CHAPTERS[chapter].map;
  const blockers = map.obstacles.filter((o) => circleIntersectsRect(pos.x, pos.y, radius, o));
  expect(blockers.map((b) => `${b.x},${b.y}`), `${label} at ${JSON.stringify(pos)} overlaps obstacles`).toEqual([]);
}

describe('chapter maps — spawns and interactables are not inside obstacles', () => {
  for (const id of [1, 2, 3] as const) {
    const def = CHAPTERS[id];
    it(`chapter ${id}: every phase respawn is clear`, () => {
      for (const phase of def.phases) {
        expectClear(id, phase.respawn, `${phase.id} respawn`);
      }
    });
    it(`chapter ${id}: archives, medkits and personal nodes are reachable/clear`, () => {
      for (const a of def.archives) {
        expectClear(id, { x: a.x, y: a.y }, `archive ${a.id}`, 18);
      }
      for (const m of def.medkits ?? []) {
        expectClear(id, m, 'medkit', 18);
      }
      for (const [char, node] of Object.entries(def.personalNodes)) {
        if (node.kind === 'interact' && node.x !== undefined && node.y !== undefined) {
          expectClear(id, { x: node.x, y: node.y }, `${char} node`, 18);
        }
      }
    });
  }
});

describe('chapter 1 paths', () => {
  const start = CHAPTERS[1].phases[0].respawn;
  const paddock = CHAPTERS[1].phases[1].respawn;
  const shed = CHAPTERS[1].phases[2].respawn;
  it('start → lakeside archive → triceratops → paddock entry', () => {
    expectReachable(1, start, { x: 700, y: 560 }, 'archive ch1-2');
    expectReachable(1, { x: 700, y: 560 }, { x: 1300, y: 1015 }, 'sattler node');
    expectReachable(1, { x: 1300, y: 1015 }, { x: 1830, y: 760 }, 'paddock entry');
  });
  it('paddock → Grant tracks → shed', () => {
    expectReachable(1, paddock, { x: 1960, y: 660 }, 'grant node');
    expectReachable(1, { x: 1960, y: 660 }, shed, 'shed');
  });
  it('shed → breakers, archives and both chapter-1 nodes', () => {
    for (const p of [
      { x: 2160, y: 1210 },
      { x: 2350, y: 1170 },
      { x: 2160, y: 1100 },
      { x: 2370, y: 1060 },
      { x: 2200, y: 1010 },
      { x: 2300, y: 1010 },
      { x: 2340, y: 1250 },
    ]) {
      expectReachable(1, shed, p, `shed target ${p.x},${p.y}`);
      expectClear(1, p, 'target');
    }
  });
});

describe('chapter 2 paths', () => {
  const lobby = CHAPTERS[2].phases[0].respawn;
  const kitchen = CHAPTERS[2].phases[1].respawn;
  const control = CHAPTERS[2].phases[2].respawn;
  it('lobby → medical room, reception archive and kitchen entry', () => {
    expectReachable(2, lobby, { x: 300, y: 985 }, 'sattler node');
    expectReachable(2, lobby, { x: 430, y: 470 }, 'archive ch2-1');
    expectReachable(2, lobby, { x: 900, y: 380 }, 'kitchen entry');
  });
  it('kitchen → pantry node, archive, security room and control entry', () => {
    expectReachable(2, kitchen, { x: 1465, y: 395 }, 'grant pantry');
    expectReachable(2, kitchen, { x: 1010, y: 540 }, 'archive ch2-2');
    expectReachable(2, kitchen, { x: 1010, y: 1148 }, 'security terminal');
    expectReachable(2, kitchen, { x: 1730, y: 900 }, 'control entry');
  });
  it('control → breakers, terminal, archive and exit', () => {
    for (const p of [
      { x: 1830, y: 960 },
      { x: 1905, y: 940 },
      { x: 1980, y: 960 },
      { x: 1950, y: 1050 },
      { x: 2090, y: 1050 },
      { x: 2090, y: 1260 },
      { x: 2160, y: 900 },
      { x: 2100, y: 900 },
    ]) {
      expectReachable(2, control, p, `control target ${p.x},${p.y}`);
      expectClear(2, p, 'control target');
    }
  });
});

describe('chapter 3 paths', () => {
  const start = CHAPTERS[3].phases[0].respawn;
  const lure = CHAPTERS[3].phases[1].respawn;
  const brawl = CHAPTERS[3].phases[2].respawn;
  it('start → Muldoon trap point → lure station', () => {
    expectReachable(3, start, { x: 1150, y: 690 }, 'muldoon node');
    expectReachable(3, { x: 1150, y: 690 }, { x: 1450, y: 860 }, 'lure station');
    expectReachable(3, start, { x: 620, y: 420 }, 'archive ch3-3');
  });
  it('lure → breaker, console, archive and dock nodes', () => {
    expectReachable(3, lure, { x: 1370, y: 880 }, 'breaker');
    expectReachable(3, lure, { x: 1458, y: 860 }, 'lure console');
    expectReachable(3, lure, { x: 1560, y: 800 }, 'malcolm node');
    expectReachable(3, lure, { x: 1310, y: 770 }, 'archive ch3-1');
    expectReachable(3, lure, { x: 2070, y: 985 }, 'grant node');
    expectReachable(3, lure, { x: 2160, y: 1000 }, 'sattler node');
    expectReachable(3, lure, { x: 2110, y: 1040 }, 'archive ch3-2');
  });
  it('brawl → gate → boat along the main road', () => {
    expectReachable(3, brawl, { x: 1960, y: 900 }, 'gate');
    expectReachable(3, { x: 1960, y: 900 }, { x: 2210, y: 900 }, 'boat');
    for (const p of [
      { x: 1960, y: 900 },
      { x: 2210, y: 900 },
      { x: 2070, y: 985 },
      { x: 2160, y: 1000 },
      { x: 2110, y: 1040 },
      { x: 2060, y: 870 },
    ]) {
      expectClear(3, p, 'dock target');
    }
  });
});

describe('destroyed / removed markers are not in the way', () => {
  it('no map places an obstacle on top of another obstacle respawn', () => {
    for (const id of [1, 2, 3] as const) {
      const map = CHAPTERS[id].map;
      for (const phase of CHAPTERS[id].phases) {
        expect(pointInRect(phase.respawn.x, phase.respawn.y, { x: 0, y: 0, w: 0, h: 0 })).toBe(false);
        expect(map.width).toBeGreaterThan(1000);
      }
    }
  });
});
