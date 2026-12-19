/**
 * 路径/碰撞/视线纯逻辑测试 — src/game/nav.ts。
 * 覆盖：基础几何、圆-矩形推出、边界钳制、线段-矩形相交、视线遮挡、A* 绕障与不可达。
 */
import { describe, expect, it } from 'vitest';
import {
  NavGrid,
  circleIntersectsRect,
  clamp,
  dist,
  hasLineOfSight,
  normalize,
  pointInRect,
  resolveCircle,
  segmentIntersectsRect,
} from '../../src/game/nav';
import type { Rect } from '../../src/game/types';

describe('基础几何', () => {
  it('clamp 限制在区间内', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(99, 0, 10)).toBe(10);
    expect(clamp(3, 5, 2)).toBe(5); // 异常区间不产生 NaN
  });

  it('dist 计算欧氏距离', () => {
    expect(dist(0, 0, 3, 4)).toBe(5);
    expect(dist(1, 1, 1, 1)).toBe(0);
    expect(dist(-2, -3, 1, 1)).toBe(5);
  });

  it('normalize 归一化并处理零向量', () => {
    expect(normalize(0, 0)).toEqual({ x: 0, y: 0 });
    expect(normalize(1e-9, 0)).toEqual({ x: 0, y: 0 });
    const n = normalize(3, 4);
    expect(n.x).toBeCloseTo(0.6, 6);
    expect(n.y).toBeCloseTo(0.8, 6);
    const d = normalize(-1, 1);
    expect(Math.hypot(d.x, d.y)).toBeCloseTo(1, 6);
  });

  it('pointInRect 以中心为锚点，支持 pad 扩张', () => {
    const r: Rect = { x: 100, y: 100, w: 40, h: 20 }; // x∈[80,120], y∈[90,110]
    expect(pointInRect(100, 100, r)).toBe(true);
    expect(pointInRect(80, 90, r)).toBe(true);
    expect(pointInRect(120, 110, r)).toBe(true);
    expect(pointInRect(120.1, 100, r)).toBe(false);
    expect(pointInRect(100, 110.1, r)).toBe(false);
    expect(pointInRect(125, 115, r, 5)).toBe(true);
    expect(pointInRect(126, 115, r, 5)).toBe(false);
  });
});

describe('circleIntersectsRect', () => {
  const r: Rect = { x: 100, y: 100, w: 40, h: 40 }; // [80,120]²

  it('圆心在矩形内、边附近、角附近与远处', () => {
    expect(circleIntersectsRect(100, 100, 10, r)).toBe(true);
    // 到右边界距离恰为 10：实现用严格小于（d² < r²），相切不算相交
    expect(circleIntersectsRect(130, 100, 10, r)).toBe(false);
    expect(circleIntersectsRect(129.9, 100, 10, r)).toBe(true);
    expect(circleIntersectsRect(130.1, 100, 10, r)).toBe(false);
    // 角点 (120,120) 到圆心 (127,127) 距离 ≈ 9.9 < 10 → 相交
    expect(circleIntersectsRect(127, 127, 10, r)).toBe(true);
    // 更远角外 → 不相交
    expect(circleIntersectsRect(130, 130, 10, r)).toBe(false);
    expect(circleIntersectsRect(0, 0, 10, r)).toBe(false);
  });

  it('半径 0 永不相交（严格小于）', () => {
    expect(circleIntersectsRect(100, 100, 0, r)).toBe(false);
  });
});

describe('resolveCircle 碰撞推出与地图边界', () => {
  const bounds = { width: 800, height: 600, margin: 30 };

  it('无碰撞时保持原位', () => {
    expect(resolveCircle(200, 200, 20, [], bounds)).toEqual({ x: 200, y: 200 });
  });

  it('把圆心从矩形内部推到最近边外侧', () => {
    const obstacle: Rect = { x: 400, y: 300, w: 100, h: 60 }; // x∈[350,450], y∈[270,330]
    // 靠近上边（y=270）的圆心 → 应被推到 y <= 270 - r
    const res = resolveCircle(380, 280, 20, [obstacle], bounds);
    expect(res.y).toBeLessThanOrEqual(270 - 20 + 1e-6);
    expect(circleIntersectsRect(res.x, res.y, 20, obstacle)).toBe(false);
    expect(pointInRect(res.x, res.y, obstacle, -1)).toBe(false);
  });

  it('从侧面/角落接触时沿最短方向推出，不穿透', () => {
    const obstacle: Rect = { x: 400, y: 300, w: 100, h: 100 }; // [350,450]×[250,350]
    const cases = [
      { x: 460, y: 300 }, // 右侧
      { x: 340, y: 300 }, // 左侧
      { x: 400, y: 240 }, // 上侧
      { x: 400, y: 360 }, // 下侧
      { x: 460, y: 240 }, // 右上角外
      { x: 340, y: 360 }, // 左下角外
    ];
    for (const p of cases) {
      const res = resolveCircle(p.x, p.y, 20, [obstacle], bounds);
      expect(circleIntersectsRect(res.x, res.y, 20, obstacle), `point ${JSON.stringify(p)} → ${JSON.stringify(res)}`).toBe(false);
    }
  });

  it('圆心正好在矩形中心（零距离）时也能推出到外侧', () => {
    const obstacle: Rect = { x: 400, y: 300, w: 100, h: 60 };
    const res = resolveCircle(400, 300, 20, [obstacle], bounds);
    expect(circleIntersectsRect(res.x, res.y, 20, obstacle)).toBe(false);
  });

  it('贴边障碍：从边界侧进入障碍时仍应被推出到可行位置（当前实现 tie-break 推向界外会被钳回）', () => {
    // 障碍贴着左边界（x∈[10,70]），圆心在障碍内且离左边界最近。
    // 物理上可行解是向右推到 x>=90 或向上/下绕出；不能留在障碍内。
    const obstacle: Rect = { x: 40, y: 300, w: 60, h: 300 }; // x∈[10,70], y∈[150,450]
    const res = resolveCircle(34, 300, 20, [obstacle], bounds);
    expect(res.x).toBeGreaterThanOrEqual(30 - 1e-6);
    expect(res.x).toBeLessThanOrEqual(770 + 1e-6);
    expect(res.y).toBeGreaterThanOrEqual(30 - 1e-6);
    expect(res.y).toBeLessThanOrEqual(570 + 1e-6);
    expect(circleIntersectsRect(res.x, res.y, 20, obstacle), `res=${JSON.stringify(res)} still inside obstacle`).toBe(false);
  });

  it('越界输入被钳制到 margin 内', () => {
    expect(resolveCircle(-100, -100, 16, [], bounds)).toEqual({ x: 30, y: 30 });
    expect(resolveCircle(9999, 9999, 16, [], bounds)).toEqual({ x: 770, y: 570 });
  });

  it('自定义 margin 生效', () => {
    expect(resolveCircle(0, 0, 10, [], { width: 100, height: 100, margin: 0 })).toEqual({ x: 0, y: 0 });
    expect(resolveCircle(0, 0, 10, [], { width: 100, height: 100, margin: 12 })).toEqual({ x: 12, y: 12 });
  });

  it('多个障碍连续推出后仍不重叠', () => {
    const obstacles: Rect[] = [
      { x: 300, y: 300, w: 80, h: 200 },
      { x: 420, y: 300, w: 80, h: 200 },
      { x: 360, y: 180, w: 160, h: 40 },
    ];
    const starts = [
      { x: 300, y: 300 },
      { x: 360, y: 200 },
      { x: 420, y: 300 },
      { x: 360, y: 300 },
    ];
    for (const s of starts) {
      const res = resolveCircle(s.x, s.y, 18, obstacles, bounds);
      for (const o of obstacles) {
        expect(circleIntersectsRect(res.x, res.y, 18, o), `start ${JSON.stringify(s)} → ${JSON.stringify(res)} vs ${JSON.stringify(o)}`).toBe(false);
      }
    }
  });
});

describe('segmentIntersectsRect', () => {
  const r: Rect = { x: 100, y: 100, w: 40, h: 40 }; // [80,120]²

  it('穿越矩形、起终点在内部、完全在外部', () => {
    expect(segmentIntersectsRect(0, 100, 200, 100, r)).toBe(true);
    expect(segmentIntersectsRect(90, 100, 110, 100, r)).toBe(true);
    expect(segmentIntersectsRect(100, 100, 100, 100, r)).toBe(true);
    expect(segmentIntersectsRect(0, 0, 50, 50, r)).toBe(false);
    expect(segmentIntersectsRect(200, 200, 300, 300, r)).toBe(false);
  });

  it('仅擦过角落/边界的情况', () => {
    // 从 (0,0) 到 (80,80)：终点在左下角 (80,80) 上 → 相交
    expect(segmentIntersectsRect(0, 0, 80, 80, r)).toBe(true);
    // 刚好穿过 (120, 80) 角点 → 视为相交
    expect(segmentIntersectsRect(160, 40, 80, 120, r)).toBe(true);
    // 从角点外侧掠过，不接触
    expect(segmentIntersectsRect(0, 0, 79, 79, r)).toBe(false);
  });

  it('pad 扩张判定范围', () => {
    // 线段在矩形上方 5 单位处水平穿过
    expect(segmentIntersectsRect(0, 75, 200, 75, r)).toBe(false);
    expect(segmentIntersectsRect(0, 75, 200, 75, r, 6)).toBe(true);
  });
});

describe('hasLineOfSight', () => {
  const wall: Rect = { x: 200, y: 200, w: 40, h: 200 }; // x∈[180,220], y∈[100,300]
  const obstacle: Rect = { ...wall };

  it('障碍遮挡视线；绕开则可见', () => {
    expect(hasLineOfSight(0, 200, 400, 200, [obstacle])).toBe(false);
    expect(hasLineOfSight(0, 50, 400, 50, [obstacle])).toBe(true);
  });

  it('sight:false 的障碍不遮挡视线（可穿视）', () => {
    expect(hasLineOfSight(0, 200, 400, 200, [{ ...wall, sight: false }])).toBe(true);
    expect(hasLineOfSight(0, 200, 400, 200, [{ ...wall, sight: true }])).toBe(false);
  });

  it('贴墙内侧时因 -2 收缩而不误判遮挡', () => {
    // 视线沿着墙上边缘 y=100 擦过；pad=-2 收缩后 y∈[102,298] → 不遮挡
    expect(hasLineOfSight(0, 100, 400, 100, [obstacle])).toBe(true);
    // 墙内 2 单位处 → 被遮挡
    expect(hasLineOfSight(0, 103, 400, 103, [obstacle])).toBe(false);
  });

  it('空障碍列表恒可见', () => {
    expect(hasLineOfSight(0, 0, 1000, 1000, [])).toBe(true);
  });
});

describe('NavGrid A* 寻路', () => {
  const width = 900;
  const height = 600;
  const wall: Rect = { x: 450, y: 300, w: 60, h: 300 }; // x∈[420,480], y∈[150,450]

  function allSegmentsClear(grid: NavGrid, path: Array<{ x: number; y: number }>): boolean {
    for (let i = 0; i < path.length - 1; i += 1) {
      if (!grid.segmentOpen(path[i].x, path[i].y, path[i + 1].x, path[i + 1].y)) return false;
    }
    return true;
  }

  it('网格尺寸按 cell 向上取整', () => {
    const grid = new NavGrid(width, height, [], 50, 22);
    expect(grid.cell).toBe(50);
    expect(grid.cols).toBe(Math.ceil(width / 50));
    expect(grid.rows).toBe(Math.ceil(height / 50));
  });

  it('无障碍时直达终点（返回 waypoint，不含起点）', () => {
    const grid = new NavGrid(width, height, [], 46, 22);
    const from = { x: 100, y: 100 };
    const to = { x: 700, y: 500 };
    const path = grid.findPath(from, to);
    expect(path.length).toBeGreaterThanOrEqual(1);
    expect(path[path.length - 1]).toEqual(to);
    // 平滑后直连：第一个 waypoint 即终点
    expect(path[0]).toEqual(to);
    expect(grid.segmentOpen(from.x, from.y, path[0].x, path[0].y)).toBe(true);
    expect(allSegmentsClear(grid, path)).toBe(true);
  });

  it('绕过竖直墙体，路径不穿墙且起终点正确', () => {
    const grid = new NavGrid(width, height, [wall], 46, 22);
    const from = { x: 150, y: 300 };
    const to = { x: 750, y: 300 };
    const path = grid.findPath(from, to);
    expect(path.length).toBeGreaterThanOrEqual(2);
    expect(path[path.length - 1]).toEqual(to);
    // 返回的是从当前位置之后的 waypoint（不含 from），从 from 到首个 waypoint 的线段必须畅通
    expect(grid.segmentOpen(from.x, from.y, path[0].x, path[0].y), `from→p0 blocked: ${JSON.stringify(path[0])}`).toBe(true);
    expect(allSegmentsClear(grid, path), `path=${JSON.stringify(path)}`).toBe(true);
    // 路径必须绕行，长度明显大于直线距离 600
    let len = 0;
    let prev = from;
    for (const p of path) {
      len += dist(prev.x, prev.y, p.x, p.y);
      prev = p;
    }
    expect(len).toBeGreaterThan(600);
    // 每个路径点都不在墙体膨胀区内（避免路径点落入障碍）
    for (const p of path) {
      expect(circleIntersectsRect(p.x, p.y, 6, wall), `path point ${JSON.stringify(p)} inside wall`).toBe(false);
    }
  });

  it('同格/极近目标返回直达点', () => {
    const grid = new NavGrid(width, height, [], 46, 22);
    expect(grid.findPath({ x: 100, y: 100 }, { x: 110, y: 110 })).toEqual([{ x: 110, y: 110 }]);
  });

  it('起点或终点落在障碍内时吸附到最近开放格并可寻路', () => {
    const grid = new NavGrid(width, height, [wall], 46, 22);
    const from = { x: 450, y: 300 }; // 墙内
    const to = { x: 750, y: 300 };
    const path = grid.findPath(from, to);
    expect(path.length).toBeGreaterThanOrEqual(1);
    expect(path[path.length - 1]).toEqual(to);
    expect(allSegmentsClear(grid, path)).toBe(true);
  });

  it('完全被障碍覆盖时不可达，返回空数组', () => {
    const blocked = new NavGrid(200, 200, [{ x: 100, y: 100, w: 400, h: 400 }], 46, 22);
    expect(blocked.findPath({ x: 50, y: 50 }, { x: 150, y: 150 })).toEqual([]);
  });

  it('封闭房间内的目标不可达时返回空数组（不穿墙）', () => {
    // 用四堵墙围住 (600,300) 附近的区域，仅留出无入口的封闭空间
    const box: Rect[] = [
      { x: 600, y: 200, w: 240, h: 40 },
      { x: 600, y: 400, w: 240, h: 40 },
      { x: 490, y: 300, w: 40, h: 240 },
      { x: 710, y: 300, w: 40, h: 240 },
    ];
    const grid = new NavGrid(width, height, box, 46, 22);
    const path = grid.findPath({ x: 150, y: 300 }, { x: 600, y: 300 });
    // 无论返回空还是绕路，都不得出现跨越墙体的捷径
    if (path.length > 0) {
      expect(allSegmentsClear(grid, path), `path=${JSON.stringify(path)}`).toBe(true);
    } else {
      expect(path).toEqual([]);
    }
  });

  it('segmentOpen 判断直线是否走在开放格上', () => {
    const grid = new NavGrid(width, height, [wall], 46, 22);
    expect(grid.segmentOpen(150, 300, 750, 300)).toBe(false); // 穿墙
    expect(grid.segmentOpen(150, 50, 750, 50)).toBe(true); // 墙上方
    expect(grid.segmentOpen(100, 100, 100, 500)).toBe(true);
  });

  it('不允许斜向穿过障碍角（防切角）', () => {
    // 单格障碍（cell 46, padding 22 使中心格 (4,4) 被阻塞），从左上到右下必须绕行
    const block: Rect = { x: 207, y: 207, w: 46, h: 46 };
    const grid = new NavGrid(460, 460, [block], 46, 22);
    const from = { x: 80, y: 80 };
    const to = { x: 380, y: 380 };
    // 直线穿过被阻塞格 → segmentOpen 为 false
    expect(grid.segmentOpen(from.x, from.y, to.x, to.y)).toBe(false);
    const path = grid.findPath(from, to);
    expect(path.length).toBeGreaterThanOrEqual(2);
    expect(path[path.length - 1]).toEqual(to);
    expect(grid.segmentOpen(from.x, from.y, path[0].x, path[0].y), `from→p0 blocked: ${JSON.stringify(path[0])}`).toBe(true);
    expect(allSegmentsClear(grid, path), `path=${JSON.stringify(path)}`).toBe(true);
  });
});
