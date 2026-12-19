import type { Rect, Vec2 } from './types';

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

export function normalize(x: number, y: number): Vec2 {
  const len = Math.hypot(x, y);
  if (len < 1e-6) return { x: 0, y: 0 };
  return { x: x / len, y: y / len };
}

export function pointInRect(x: number, y: number, rect: Rect, pad = 0): boolean {
  return Math.abs(x - rect.x) <= rect.w / 2 + pad && Math.abs(y - rect.y) <= rect.h / 2 + pad;
}

export function circleIntersectsRect(x: number, y: number, radius: number, rect: Rect): boolean {
  const cx = clamp(x, rect.x - rect.w / 2, rect.x + rect.w / 2);
  const cy = clamp(y, rect.y - rect.h / 2, rect.y + rect.h / 2);
  return (x - cx) ** 2 + (y - cy) ** 2 < radius * radius;
}

export interface MoveBounds {
  width: number;
  height: number;
  margin?: number;
}

/** Push a circle out of all obstacles and clamp to the map. */
export function resolveCircle(
  x: number,
  y: number,
  radius: number,
  obstacles: readonly Rect[],
  bounds: MoveBounds,
): Vec2 {
  const margin = bounds.margin ?? 34;
  let px = clamp(x, margin, bounds.width - margin);
  let py = clamp(y, margin, bounds.height - margin);
  for (let iter = 0; iter < 3; iter += 1) {
    for (const o of obstacles) {
      const halfW = o.w / 2;
      const halfH = o.h / 2;
      const cx = clamp(px, o.x - halfW, o.x + halfW);
      const cy = clamp(py, o.y - halfH, o.y + halfH);
      let dx = px - cx;
      let dy = py - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 < radius * radius) {
        if (d2 > 0.0001) {
          const d = Math.sqrt(d2);
          const push = radius - d + 0.01;
          px += (dx / d) * push;
          py += (dy / d) * push;
        } else {
          // Center is inside the obstacle: choose the closest exit that is
          // actually feasible inside the map bounds (a boundary-side exit can
          // otherwise be clamped straight back into the obstacle).
          const left = px - (o.x - halfW);
          const right = o.x + halfW - px;
          const bottom = py - (o.y - halfH);
          const top = o.y + halfH - py;
          const minX = margin;
          const maxX = bounds.width - margin;
          const minY = margin;
          const maxY = bounds.height - margin;
          const candidates = [
            { x: o.x - halfW - radius - 0.01, y: py, d: left, ok: o.x - halfW - radius - 0.01 >= minX - 1e-6 },
            { x: o.x + halfW + radius + 0.01, y: py, d: right, ok: o.x + halfW + radius + 0.01 <= maxX + 1e-6 },
            { x: px, y: o.y - halfH - radius - 0.01, d: bottom, ok: o.y - halfH - radius - 0.01 >= minY - 1e-6 },
            { x: px, y: o.y + halfH + radius + 0.01, d: top, ok: o.y + halfH + radius + 0.01 <= maxY + 1e-6 },
          ];
          const feasible = candidates.filter((c) => c.ok).sort((a, b) => a.d - b.d);
          const pick = feasible[0] ?? candidates.sort((a, b) => a.d - b.d)[0];
          px = pick.x;
          py = pick.y;
        }
      }
    }
    px = clamp(px, margin, bounds.width - margin);
    py = clamp(py, margin, bounds.height - margin);
  }
  return { x: px, y: py };
}

export function segmentIntersectsRect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  rect: Rect,
  pad = 0,
): boolean {
  const minX = rect.x - rect.w / 2 - pad;
  const maxX = rect.x + rect.w / 2 + pad;
  const minY = rect.y - rect.h / 2 - pad;
  const maxY = rect.y + rect.h / 2 + pad;
  const dx = bx - ax;
  const dy = by - ay;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (Math.abs(p) < 1e-9) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  if (clip(-dx, ax - minX) && clip(dx, maxX - ax) && clip(-dy, ay - minY) && clip(dy, maxY - ay)) {
    return t0 <= t1;
  }
  return false;
}

export function hasLineOfSight(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  obstacles: ReadonlyArray<Rect & { sight?: boolean }>,
): boolean {
  for (const o of obstacles) {
    if (o.sight === false) continue;
    if (segmentIntersectsRect(ax, ay, bx, by, o, -2)) return false;
  }
  return true;
}

interface GridNode {
  i: number;
  j: number;
  g: number;
  f: number;
  parent: GridNode | null;
}

/**
 * Lightweight grid A* used by stalking dinosaurs. The grid inflates obstacles
 * by the padding passed to the constructor.
 */
export class NavGrid {
  readonly cell: number;
  readonly cols: number;
  readonly rows: number;
  readonly width: number;
  readonly height: number;
  private readonly blocked: Uint8Array;
  private readonly padding: number;

  constructor(width: number, height: number, obstacles: readonly Rect[], cell = 46, padding = 22) {
    this.width = width;
    this.height = height;
    this.cell = cell;
    this.padding = padding;
    this.cols = Math.ceil(width / cell);
    this.rows = Math.ceil(height / cell);
    this.blocked = new Uint8Array(this.cols * this.rows);
    const margin = 28;
    for (let j = 0; j < this.rows; j += 1) {
      for (let i = 0; i < this.cols; i += 1) {
        const cx = (i + 0.5) * cell;
        const cy = (j + 0.5) * cell;
        let block = cx < margin || cy < margin || cx > width - margin || cy > height - margin;
        if (!block) {
          for (const o of obstacles) {
            if (circleIntersectsRect(cx, cy, padding, o)) {
              block = true;
              break;
            }
          }
        }
        this.blocked[j * this.cols + i] = block ? 1 : 0;
      }
    }
  }

  private idx(i: number, j: number): number {
    return j * this.cols + i;
  }

  private cellOf(x: number, y: number): { i: number; j: number } {
    return {
      i: clamp(Math.floor(x / this.cell), 0, this.cols - 1),
      j: clamp(Math.floor(y / this.cell), 0, this.rows - 1),
    };
  }

  private isBlockedCell(i: number, j: number): boolean {
    if (i < 0 || j < 0 || i >= this.cols || j >= this.rows) return true;
    return this.blocked[this.idx(i, j)] === 1;
  }

  private nearestOpen(i: number, j: number, maxR = 6): { i: number; j: number } {
    if (!this.isBlockedCell(i, j)) return { i, j };
    for (let r = 1; r <= maxR; r += 1) {
      for (let dj = -r; dj <= r; dj += 1) {
        for (let di = -r; di <= r; di += 1) {
          if (Math.abs(di) !== r && Math.abs(dj) !== r) continue;
          if (!this.isBlockedCell(i + di, j + dj)) return { i: i + di, j: j + dj };
        }
      }
    }
    return { i, j };
  }

  findPath(from: Vec2, to: Vec2): Vec2[] {
    const start0 = this.cellOf(from.x, from.y);
    const goal0 = this.cellOf(to.x, to.y);
    const start = this.nearestOpen(start0.i, start0.j, 8);
    const goal = this.nearestOpen(goal0.i, goal0.j, 8);
    if (this.isBlockedCell(start.i, start.j) || this.isBlockedCell(goal.i, goal.j)) return [];
    const startId = this.idx(start.i, start.j);
    const goalId = this.idx(goal.i, goal.j);
    if (startId === goalId) return [{ x: to.x, y: to.y }];

    const open: GridNode[] = [];
    const bestG = new Map<number, number>();
    const startNode: GridNode = {
      i: start.i,
      j: start.j,
      g: 0,
      f: Math.hypot(goal.i - start.i, goal.j - start.j),
      parent: null,
    };
    open.push(startNode);
    bestG.set(startId, 0);
    let iterations = 0;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ];

    while (open.length > 0 && iterations < 3000) {
      iterations += 1;
      let bestIdx = 0;
      for (let k = 1; k < open.length; k += 1) {
        if (open[k].f < open[bestIdx].f) bestIdx = k;
      }
      const current = open.splice(bestIdx, 1)[0];
      const curId = this.idx(current.i, current.j);
      if (curId === goalId) {
        const raw: Vec2[] = [];
        let node: GridNode | null = current;
        while (node) {
          raw.push({ x: (node.i + 0.5) * this.cell, y: (node.j + 0.5) * this.cell });
          node = node.parent;
        }
        raw.reverse();
        raw[0] = { x: from.x, y: from.y };
        raw[raw.length - 1] = { x: to.x, y: to.y };
        return this.smooth(raw);
      }
      for (const [di, dj] of dirs) {
        const ni = current.i + di;
        const nj = current.j + dj;
        if (this.isBlockedCell(ni, nj)) continue;
        if (di !== 0 && dj !== 0) {
          if (this.isBlockedCell(current.i + di, current.j) || this.isBlockedCell(current.i, current.j + dj)) continue;
        }
        const step = di !== 0 && dj !== 0 ? Math.SQRT2 : 1;
        const g = current.g + step;
        const nid = this.idx(ni, nj);
        const prev = bestG.get(nid);
        if (prev !== undefined && prev <= g) continue;
        bestG.set(nid, g);
        const h = Math.hypot(goal.i - ni, goal.j - nj);
        open.push({ i: ni, j: nj, g, f: g + h, parent: current });
      }
    }
    return [];
  }

  private lineClearGrid(a: Vec2, b: Vec2): boolean {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (this.cell * 0.45));
    for (let s = 1; s < steps; s += 1) {
      const t = s / steps;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const { i, j } = this.cellOf(x, y);
      if (this.isBlockedCell(i, j)) return false;
    }
    return true;
  }

  private smooth(points: Vec2[]): Vec2[] {
    if (points.length <= 2) return points.slice(1);
    const out: Vec2[] = [];
    let anchor = 0;
    while (anchor < points.length - 1) {
      let next = anchor + 1;
      for (let k = points.length - 1; k > anchor; k -= 1) {
        if (this.lineClearGrid(points[anchor], points[k])) {
          next = k;
          break;
        }
      }
      out.push(points[next]);
      anchor = next;
    }
    return out;
  }

  /** True when a straight segment stays on open cells (for path shortcuts). */
  segmentOpen(ax: number, ay: number, bx: number, by: number): boolean {
    return this.lineClearGrid({ x: ax, y: ay }, { x: bx, y: by });
  }
}
