/**
 * v2.0 Pause menu (map / quests / codex / inventory / settings / help),
 * Safehouse Base (rest/save/resupply/wait/upgrades/crafting) and Archive reader.
 */
import type {
  ArchiveModel, BaseAction, BaseModel, CodexModel, InventoryModel, MapMarkerModel, MapModel,
  MaterialId, PauseModel, QuestLogItem, Settings, UpgradeId,
} from './contract';
import {
  DIFF_INFO, DIFFICULTY_SHORT, esc, fmtSavedAt, iconHtml, portraitHtml, refreshIcons,
} from './dom';
import type { ScreenController, ScreenHost } from './host';
import { helpMarkup } from './title';

/* --------------------------------- shared -------------------------------- */

const MATERIAL_ORDER: MaterialId[] = ['electronics', 'metal', 'cloth', 'chemicals', 'wood'];
const MATERIAL_LABEL: Record<MaterialId, string> = {
  electronics: '电子元件', metal: '金属零件', cloth: '布料', chemicals: '化学品', wood: '木料',
};

function chipsFromMaterials(cost: Partial<Record<MaterialId, number>>, have?: Record<MaterialId, number>): string {
  return MATERIAL_ORDER.filter((id) => (cost[id] ?? 0) > 0)
    .map((id) => {
      const need = cost[id] ?? 0;
      const lack = have ? need > (have[id] ?? 0) : false;
      return `<span class="v2-cost-chip ${lack ? 'is-lack' : ''}">${iconHtml({}, `material:${id}`, 13)}<b>${MATERIAL_LABEL[id]}</b><em>${need}${have ? ` / ${have[id] ?? 0}` : ''}</em></span>`;
    })
    .join('');
}

type CostLike = {
  materials?: Partial<Record<MaterialId, number>>;
  parts?: Partial<Record<'part_barricade' | 'part_light', number>>;
};

function costMarkup(cost: CostLike, have?: Record<MaterialId, number>): string {
  const parts = cost.parts ?? {};
  const partKeys = (['part_barricade', 'part_light'] as const).filter((k) => (parts[k] ?? 0) > 0);
  return `${chipsFromMaterials(cost.materials ?? {}, have)}${partKeys
    .map((k) => `<span class="v2-cost-chip is-part">${iconHtml({}, `item:${k}`, 13)}<b>${k === 'part_barricade' ? '路障部件' : '照明部件'}</b><em>${parts[k]}</em></span>`)
    .join('')}`;
}

function tabBtn(id: string, icon: string, label: string, active: boolean, testid: string, badge?: string | number): string {
  return `<button type="button" class="v2-tab ${active ? 'is-on' : ''}" data-tab="${id}" data-testid="${testid}" aria-selected="${active}" role="tab">
    ${iconHtml({}, icon, 17)}<span>${esc(label)}</span>${badge !== undefined && badge !== '' ? `<em>${esc(String(badge))}</em>` : ''}
  </button>`;
}

/* ---------------------------------- map ---------------------------------- */

const MAP_COLORS: Record<MapMarkerModel['kind'], { fill: string; stroke: string; glyph: string }> = {
  player: { fill: '#ffd08a', stroke: '#1b1206', glyph: '▲' },
  objective: { fill: '#f0b352', stroke: '#1b1206', glyph: '◆' },
  safehouse: { fill: '#8fc49b', stroke: '#0a1a12', glyph: '⌂' },
  quest: { fill: '#e4c169', stroke: '#1b1406', glyph: '✦' },
  cache: { fill: '#7fb9c9', stroke: '#07161a', glyph: '▣' },
  nest: { fill: '#d2604a', stroke: '#1d0806', glyph: '◉' },
  npc: { fill: '#8fd0c4', stroke: '#061a18', glyph: '☗' },
  trex: { fill: '#e24b3a', stroke: '#1f0503', glyph: '☠' },
  exit: { fill: '#a8dcc9', stroke: '#071a14', glyph: '↗' },
};

export class MapCanvasRenderer {
  /** Called after each draw with the explored percentage (0-100). */
  onDrawn: ((pct: number) => void) | null = null;
  private ro: ResizeObserver | null = null;
  private raf = 0;
  private canvas: HTMLCanvasElement | null = null;
  private model: MapModel | null = null;
  private readonly onResize = (): void => this.schedule();
  private readonly onWinResize = (): void => this.schedule();

  mount(canvas: HTMLCanvasElement, model: MapModel): void {
    this.canvas = canvas;
    this.model = model;
    this.ro?.disconnect();
    try {
      this.ro = new ResizeObserver(() => this.schedule());
      this.ro.observe(canvas);
    } catch {
      this.ro = null;
    }
    window.addEventListener('resize', this.onWinResize);
    canvas.addEventListener('click', this.onCanvasClick);
    this.schedule();
  }

  update(model: MapModel): void {
    this.model = model;
    this.schedule();
  }

  dispose(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ro?.disconnect();
    this.ro = null;
    window.removeEventListener('resize', this.onWinResize);
    this.canvas?.removeEventListener('click', this.onCanvasClick);
    this.canvas = null;
    this.model = null;
  }

  private onCanvasClick = (e: MouseEvent): void => {
    const c = this.canvas;
    const m = this.model;
    if (!c || !m) return;
    const r = c.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const pt = this.toCanvas(m, r.width, r.height, e.clientX - r.left, e.clientY - r.top);
    // Hit test markers to show a temporary tooltip in the canvas title area.
    c.dataset.hover = '';
    let best: MapMarkerModel | null = null;
    let bestD = 22;
    for (const mk of m.markers) {
      const p = this.worldToCanvas(m, r.width, r.height, mk.x, mk.y);
      const d = Math.hypot(p.x - pt.x, p.y - pt.y);
      if (d < bestD) {
        bestD = d;
        best = mk;
      }
    }
    if (best) {
      c.dataset.hover = `${best.label ?? best.kind} · 距离 ${Math.round(Math.hypot(best.x - m.player.x, best.y - m.player.y))}m`;
      this.schedule();
    }
  };

  private toCanvas(m: MapModel, w: number, h: number, x: number, y: number): { x: number; y: number } {
    const pad = 18;
    const availW = Math.max(10, w - pad * 2);
    const availH = Math.max(10, h - pad * 2);
    const s = Math.min(availW / m.width, availH / m.height);
    const ox = (w - m.width * s) / 2;
    const oy = (h - m.height * s) / 2;
    return { x: x * s + ox, y: y * s + oy };
  }

  private worldToCanvas(m: MapModel, w: number, h: number, x: number, y: number): { x: number; y: number } {
    return this.toCanvas(m, w, h, x, y);
  }

  private schedule(): void {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.draw();
    });
  }

  private draw(): void {
    const canvas = this.canvas;
    const m = this.model;
    if (!canvas || !m) return;
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(120, Math.round(rect.width));
    const cssH = Math.max(120, Math.round(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    // backdrop
    const bg = ctx.createLinearGradient(0, 0, cssW, cssH);
    bg.addColorStop(0, '#0a1613');
    bg.addColorStop(0.55, '#0c1b16');
    bg.addColorStop(1, '#070f0d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cssW, cssH);
    // subtle topographic grid
    ctx.save();
    ctx.strokeStyle = 'rgba(160, 190, 170, 0.055)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= cssW; x += 42) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, cssH);
      ctx.stroke();
    }
    for (let y = 0; y <= cssH; y += 42) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(cssW, y + 0.5);
      ctx.stroke();
    }
    ctx.restore();

    const pad = 18;
    const availW = Math.max(10, cssW - pad * 2);
    const availH = Math.max(10, cssH - pad * 2);
    const s = Math.min(availW / m.width, availH / m.height);
    const ox = (cssW - m.width * s) / 2;
    const oy = (cssH - m.height * s) / 2;
    const mw = m.width * s;
    const mh = m.height * s;

    // "page" frame
    ctx.save();
    ctx.fillStyle = 'rgba(7, 15, 12, 0.86)';
    ctx.strokeStyle = 'rgba(210, 190, 150, 0.26)';
    ctx.lineWidth = 1;
    ctx.fillRect(ox, oy, mw, mh);
    ctx.strokeRect(ox + 0.5, oy + 0.5, mw - 1, mh - 1);
    // faint terrain bands (procedural contour-ish curves)
    const bands = 7;
    for (let b = 0; b < bands; b += 1) {
      const t = b / (bands - 1);
      ctx.beginPath();
      ctx.strokeStyle = `rgba(90, 132, 112, ${0.09 + 0.05 * ((b * 37) % 5) / 5})`;
      ctx.lineWidth = 1;
      for (let i = 0; i <= 24; i += 1) {
        const px = ox + (i / 24) * mw;
        const py = oy + mh * (0.12 + t * 0.76) + Math.sin(i * 0.9 + b * 1.7) * mh * 0.045 + Math.cos(i * 0.37 + b) * mh * 0.03;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();

    // markers under fog? First fog dots, then markers (markers visible only when discovered).
    const exp = m.explored;
    const cols = Math.max(1, exp.cols);
    const rows = Math.max(1, exp.rows);
    let bits = '';
    try {
      bits = exp.bits || '';
    } catch {
      bits = '';
    }
    // Engine encodeBits: 2 hex chars per byte, little-endian bit order within each byte.
    const isExplored = (idx: number): boolean => {
      const off = (idx >> 3) * 2;
      if (off + 2 > bits.length) return false;
      const val = parseInt(bits.slice(off, off + 2), 16);
      if (Number.isNaN(val)) return false;
      return ((val >> (idx & 7)) & 1) === 1;
    };
    let exploredCount = 0;
    const cw = mw / cols;
    const chh = mh / rows;
    ctx.save();
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const ex = isExplored(r * cols + c);
        if (ex) {
          exploredCount += 1;
          continue;
        }
        ctx.fillStyle = 'rgba(4, 9, 8, 0.9)';
        ctx.fillRect(ox + c * cw, oy + r * chh, cw + 0.6, chh + 0.6);
      }
    }
    // explored cells get a faint green wash + light edge
    ctx.fillStyle = 'rgba(86, 132, 108, 0.1)';
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (isExplored(r * cols + c)) ctx.fillRect(ox + c * cw, oy + r * chh, cw + 0.4, chh + 0.4);
      }
    }
    ctx.restore();

    // markers
    const labelJobs: Array<{ x: number; y: number; label: string; kind: MapMarkerModel['kind'] }> = [];
    const MAP_LABEL_PRIORITY: Partial<Record<MapMarkerModel['kind'], number>> = {
      player: 0, objective: 1, safehouse: 2, quest: 3, trex: 4, npc: 5, exit: 6, cache: 7, nest: 8,
    };
    for (const mk of m.markers) {
      if (mk.discovered === false) continue;
      const p = this.worldToCanvas(m, cssW, cssH, mk.x, mk.y);
      const style = MAP_COLORS[mk.kind] ?? MAP_COLORS.quest;
      const isPlayer = mk.kind === 'player';
      if (isPlayer) continue;
      const pulse = mk.kind === 'objective' || mk.kind === 'trex';
      if (pulse) {
        const t = (performance.now() % 1600) / 1600;
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, 9 + t * 14, 0, Math.PI * 2);
        ctx.strokeStyle = style.fill;
        ctx.globalAlpha = 0.55 * (1 - t);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      if (mk.kind === 'objective' || mk.kind === 'quest' || mk.kind === 'cache' || mk.kind === 'exit') {
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = style.fill;
        ctx.strokeStyle = style.stroke;
        ctx.lineWidth = 2;
        const sz = mk.kind === 'objective' ? 7 : 5.5;
        ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
        ctx.strokeRect(-sz, -sz, sz * 2, sz * 2);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, mk.kind === 'safehouse' ? 7.5 : 6, 0, Math.PI * 2);
        ctx.fillStyle = style.fill;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = style.stroke;
        ctx.stroke();
      }
      ctx.restore();
      const label = mk.label || '';
      if (label) labelJobs.push({ x: p.x, y: p.y, label, kind: mk.kind });
    }
    // labels on top of markers, with collision avoidance (priority: objective > safehouse > quest > trex > ...)
    {
      const placedLabels: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
      const jobs = labelJobs.sort((a, b) => (MAP_LABEL_PRIORITY[a.kind] ?? 20) - (MAP_LABEL_PRIORITY[b.kind] ?? 20));
      ctx.save();
      ctx.font = '600 10.5px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
      for (const job of jobs) {
        const tw = ctx.measureText(job.label).width;
        let lx = job.x + 11;
        let ly = job.y - 9;
        if (lx + tw + 8 > cssW - 6) lx = job.x - tw - 15;
        lx = Math.max(8, Math.min(cssW - tw - 10, lx));
        ly = Math.max(16, Math.min(cssH - 8, ly));
        const rect = { x1: lx - 4, y1: ly - 11, x2: lx + tw + 6, y2: ly + 6 };
        // skip labels whose box overlaps one already placed (or the player arrow)
        const hit = placedLabels.some((r) => !(rect.x2 <= r.x1 || rect.x1 >= r.x2 || rect.y2 <= r.y1 || rect.y1 >= r.y2));
        if (hit) continue;
        placedLabels.push(rect);
        ctx.fillStyle = 'rgba(5, 10, 9, 0.86)';
        ctx.fillRect(rect.x1, rect.y1, rect.x2 - rect.x1, rect.y2 - rect.y1);
        ctx.fillStyle = job.kind === 'trex' || job.kind === 'nest' ? '#ffb3a6' : job.kind === 'objective' ? '#ffd48b' : 'rgba(240, 233, 216, 0.94)';
        ctx.fillText(job.label, lx, ly + 1);
      }
      ctx.restore();
    }
    // player (always on top)
    const pp = this.worldToCanvas(m, cssW, cssH, m.player.x, m.player.y);
    const ang = (m.player.facing ?? 0) + Math.PI / 2;
    ctx.save();
    ctx.translate(pp.x, pp.y);
    // view cone
    const cone = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
    cone.addColorStop(0, 'rgba(255, 200, 120, 0.28)');
    cone.addColorStop(1, 'rgba(255, 200, 120, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 46, ang - 0.55, ang + 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6.5, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6.5, 7);
    ctx.closePath();
    ctx.fillStyle = '#ffd08a';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#1b1206';
    ctx.stroke();
    ctx.restore();

    // vignette
    const vg = ctx.createRadialGradient(cssW / 2, cssH / 2, Math.min(cssW, cssH) * 0.35, cssW / 2, cssH / 2, Math.max(cssW, cssH) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, cssW, cssH);

    // store exploration % for the HUD overlay
    const exploredPct = cols * rows ? Math.round((exploredCount / (cols * rows)) * 100) : 0;
    canvas.dataset.explored = String(exploredPct);
    try {
      this.onDrawn?.(exploredPct);
    } catch {
      /* ignore */
    }
    const hover = canvas.dataset.hover;
    if (hover) {
      ctx.save();
      ctx.font = '600 12px "PingFang SC", sans-serif';
      const tw = ctx.measureText(hover).width;
      ctx.fillStyle = 'rgba(8, 14, 12, 0.92)';
      ctx.strokeStyle = 'rgba(230, 185, 100, 0.5)';
      ctx.lineWidth = 1;
      ctx.fillRect(12, 12, tw + 20, 26);
      ctx.strokeRect(12.5, 12.5, tw + 19, 25);
      ctx.fillStyle = '#f3e8cf';
      ctx.fillText(hover, 22, 29);
      ctx.restore();
    }
  }
}

/* --------------------------------- Pause --------------------------------- */

type PauseTab = 'map' | 'quests' | 'codex' | 'inventory' | 'settings' | 'help';

const PAUSE_TABS: Array<{ id: PauseTab; label: string; icon: string }> = [
  { id: 'map', label: '区域地图', icon: 'ui:map' },
  { id: 'quests', label: '任务日志', icon: 'ui:quest' },
  { id: 'codex', label: '图鉴档案', icon: 'ui:archive' },
  { id: 'inventory', label: '背包', icon: 'item:medkit' },
  { id: 'settings', label: '设置', icon: 'ui:save' },
  { id: 'help', label: '操作说明', icon: 'ui:objective' },
];

export class PauseScreen implements ScreenController {
  readonly el: HTMLElement;
  private tab: PauseTab = 'map';
  private confirmQuit = false;
  private readonly map: MapCanvasRenderer;
  private contentScroll = 0;
  /** Ignore the ghost click from the HUD pause tap landing on the close corner. */
  private readonly openedAt = performance.now();

  constructor(private readonly host: ScreenHost, private model: PauseModel) {
    this.el = document.createElement('div');
    this.el.className = 'v2-screen v2-overlay-screen v2-pause';
    this.el.dataset.testid = 'pause-screen';
    this.map = new MapCanvasRenderer();
    this.el.innerHTML = this.markup();
    this.bind();
    // First open defaults to the map tab: the canvas only has a real size once
    // the screen is mounted, so attach the renderer on the next frame (and
    // ResizeObserver will repaint if the layout settles later).
    window.requestAnimationFrame(() => {
      if (this.tab === 'map' && this.el.isConnected) this.syncMap();
    });
  }

  private img(): ScreenHost['images'] {
    return this.host.images;
  }

  private markup(): string {
    const m = this.model;
    const img = this.img();
    const tabs = PAUSE_TABS.map((t) => {
      let badge: string | number | undefined;
      if (t.id === 'quests') badge = m.quests.active.length || '';
      else if (t.id === 'codex') badge = m.meta.archiveCount || '';
      return tabBtn(t.id, t.icon, t.label, this.tab === t.id, `pause-tab-${t.id}`, badge);
    }).join('');
    return `
      <div class="v2-overlay-scrim" aria-hidden="true"></div>
      <div class="v2-board v2-pause-board" role="dialog" aria-modal="true" aria-label="暂停菜单">
        <header class="v2-board-head">
          <div class="v2-board-title">
            <div class="v2-eyebrow"><span class="v2-kline"></span>ACTION SUSPENDED · 行动暂停</div>
            <h2>暂停</h2>
          </div>
          <div class="v2-pause-id">
            <span class="v2-pause-portrait">${portraitHtml(img[`portrait:${m.character}`], m.characterName, '', m.characterName)}</span>
            <div>
              <b>${esc(m.characterName)}</b>
              <span>${esc(DIFFICULTY_SHORT[m.difficulty] ?? m.difficulty)} · 第 ${m.chapter} 章 · ${esc(m.regionTitle)}</span>
            </div>
          </div>
          <div class="v2-pause-save">
            <span class="v2-pause-save-k">${iconHtml(img, 'ui:save', 13)}${esc(m.saveInfo.checkpoint)}</span>
            <em>${esc(fmtSavedAt(m.saveInfo.savedAt))} · 用时 ${esc(m.saveInfo.playTime)}</em>
          </div>
          <div class="v2-board-head-actions">
            <button type="button" class="v2-btn v2-btn-ghost v2-pause-quit" data-act="quit" data-testid="pause-quit">${iconHtml(img, 'ui:exit', 15)}<span>返回标题</span></button>
            <button type="button" class="v2-btn v2-btn-primary v2-pause-resume-top" data-act="resume" data-testid="pause-resume">${iconHtml(img, 'ui:objective', 15)}<span>继续游戏</span><em>ESC</em></button>
            <button type="button" class="v2-icon-btn" data-act="close-x" data-testid="pause-close" aria-label="继续游戏">${iconHtml(img, 'ui:exit', 18)}</button>
          </div>
        </header>
        <div class="v2-pause-body">
          <nav class="v2-pause-nav" role="tablist" aria-label="暂停菜单">
            <div class="v2-pause-tabs">${tabs}</div>
            <div class="v2-pause-nav-foot">
              <div class="v2-pause-progress">
                <span>收集进度</span>
                <div><b>档案 ${m.meta.archiveCount}</b><em>结局 ${m.meta.endingCount} / 8</em></div>
              </div>
              <p class="v2-pause-tip">进度会在进入安全屋、操作安全屋与章节节点自动保存。</p>
            </div>
          </nav>
          <section class="v2-pause-content v2-scroll" data-testid="pause-content">${this.tabMarkup()}</section>
        </div>
        ${this.confirmQuit ? this.confirmMarkup() : ''}
      </div>`;
  }

  private confirmMarkup(): string {
    const img = this.img();
    return `
      <div class="v2-overlay v2-confirm-overlay" data-testid="pause-confirm">
        <div class="v2-overlay-scrim" data-act="quit-cancel"></div>
        <div class="v2-overlay-panel v2-confirm-panel" role="alertdialog" aria-modal="true" aria-label="返回标题">
          <div class="v2-confirm-ico">${iconHtml(img, 'ui:exit', 30)}</div>
          <div class="v2-eyebrow">LEAVE ACTION</div>
          <h3>返回标题画面？</h3>
          <p>当前行动会自动保存在最近的检查点（安全屋 / 章节开始），可从标题「继续游戏」恢复。未保存的临时战斗状态将丢失。</p>
          <div class="v2-confirm-actions">
            <button type="button" class="v2-btn v2-btn-ghost" data-act="quit-cancel" data-testid="pause-confirm-cancel">留在暂停</button>
            <button type="button" class="v2-btn v2-btn-danger" data-act="quit-confirm" data-testid="pause-confirm-ok">${iconHtml(img, 'ui:exit', 16)}<span>保存并返回标题</span></button>
          </div>
        </div>
      </div>`;
  }

  private tabMarkup(): string {
    switch (this.tab) {
      case 'map':
        return this.mapMarkup();
      case 'quests':
        return this.questsMarkup();
      case 'codex':
        return this.codexMarkup();
      case 'inventory':
        return this.inventoryMarkup();
      case 'settings':
        return this.settingsMarkup();
      case 'help':
        return `<div class="v2-pane v2-pane-help"><div class="v2-pane-head"><div class="v2-eyebrow">FIELD MANUAL</div><h3>操作说明与生存要点</h3></div>${helpMarkup(this.model.help)}</div>`;
      default:
        return '';
    }
  }

  private mapMarkup(): string {
    const m = this.model;
    const map = m.map;
    const legend: Array<[MapMarkerModel['kind'], string]> = [
      ['objective', '主目标'], ['safehouse', '安全屋'], ['quest', '委托'], ['cache', '档案/补给'], ['nest', '巢穴'], ['trex', '霸王龙'], ['npc', '幸存者'],
    ];
    return `
      <div class="v2-pane v2-pane-map">
        <div class="v2-map-head">
          <div><div class="v2-eyebrow">REGION MAP · 探索地图</div><h3>${esc(map.title)}</h3></div>
          <div class="v2-map-meta">
            <span class="v2-map-chip">${iconHtml(this.img(), 'ui:map', 13)}<b>已探索</b><em data-map-explored>—</em></span>
            <span class="v2-map-chip">${iconHtml(this.img(), 'ui:objective', 13)}<b>${esc(m.objectives.mainTitle)}</b><em>${m.objectives.index} / ${m.objectives.total}</em></span>
          </div>
        </div>
        <div class="v2-map-layout">
          <div class="v2-map-canvas-wrap">
            <canvas class="v2-map-canvas" data-ref="mapCanvas" data-testid="pause-map" aria-label="区域探索地图"></canvas>
            <div class="v2-map-hint">点击标记查看名称与距离 · 迷雾随探索揭开</div>
          </div>
          <aside class="v2-map-side">
            <div class="v2-map-current">
              <div class="v2-eyebrow">CURRENT OBJECTIVE</div>
              <h4>${esc(m.objectives.mainTitle)}</h4>
              <p>${esc(m.objectives.mainDetail)}</p>
              <span class="v2-map-step">步骤 ${m.objectives.index} / ${m.objectives.total}</span>
            </div>
            <div class="v2-map-legend">
              ${legend.map(([k, label]) => `<span class="v2-legend-row" data-kind="${k}"><i style="background:${MAP_COLORS[k].fill}"></i>${esc(label)}</span>`).join('')}
            </div>
            <div class="v2-map-note">${iconHtml(this.img(), 'ui:danger', 13)}<span>地图不显示恐龙实时位置；仅显示已发现 POI、安全屋、主目标与追踪委托。</span></div>
          </aside>
        </div>
      </div>`;
  }

  private questMarkup(q: QuestLogItem): string {
    const img = this.img();
    const steps = q.steps
      .map((s) => `<li class="${s.done ? 'is-done' : ''} ${s.current ? 'is-cur' : ''}"><i>${s.done ? '✓' : s.current ? '◆' : '○'}</i><span>${esc(s.text)}</span></li>`)
      .join('');
    return `
      <article class="v2-quest-card ${q.tracked ? 'is-tracked' : ''} ${q.failed ? 'is-failed' : ''} ${q.missed ? 'is-missed' : ''}" data-quest="${esc(q.id)}">
        <header>
          <div>
            <div class="v2-quest-k">${q.tracked ? '<span class="v2-quest-track">追踪中</span>' : ''}${q.failed ? '<span class="v2-quest-fail">失败</span>' : ''}${q.missed ? '<span class="v2-quest-fail">错过</span>' : ''}<span class="v2-quest-giver">${q.giverName ? `委托人 · ${esc(q.giverName)}` : '无线电委托'}</span></div>
            <h4>${esc(q.title)}</h4>
            <p>${esc(q.summary)}</p>
          </div>
          ${q.failed || q.missed ? '' : `<button type="button" class="v2-btn v2-btn-sm ${q.tracked ? 'v2-btn-primary' : 'v2-btn-ghost'}" data-track="${esc(q.tracked ? '' : q.id)}" data-testid="pause-track-${esc(q.id)}">${iconHtml(img, 'ui:quest', 13)}<span>${q.tracked ? '取消追踪' : '追踪委托'}</span></button>`}
        </header>
        <ul class="v2-quest-steps">${steps}</ul>
      </article>`;
  }

  private questsMarkup(): string {
    const q = this.model.quests;
    const sec = (title: string, list: QuestLogItem[], cls: string, empty: string): string => `
      <section class="v2-quest-sec ${cls}">
        <div class="v2-quest-sec-head"><h4>${title}</h4><em>${list.length}</em></div>
        ${list.length ? list.map((x) => this.questMarkup(x)).join('') : `<p class="v2-empty">${empty}</p>`}
      </section>`;
    return `
      <div class="v2-pane v2-pane-quests">
        <div class="v2-pane-head"><div class="v2-eyebrow">MISSION LOG · 任务日志</div><h3>行动目标与委托</h3></div>
        <article class="v2-main-quest">
          <div class="v2-main-quest-k">${iconHtml(this.img(), 'ui:objective', 15)}<span>主线目标</span><em>MAIN OBJECTIVE · ${this.model.objectives.index} / ${this.model.objectives.total}</em></div>
          <h4>${esc(this.model.objectives.mainTitle)}</h4>
          <p>${esc(this.model.objectives.mainDetail)}</p>
        </article>
        <div class="v2-quest-cols">
          ${sec('进行中', q.active, 'is-active', '当前没有进行中的委托。与幸存者交谈或在无线电中接取委托。')}
          ${sec('已完成', q.done, 'is-done', '尚未完成任何委托。')}
          ${sec('失败', q.failed, 'is-failed', '没有失败的委托。')}
          ${sec('错过', q.missed, 'is-missed', '没有错过的委托。')}
        </div>
      </div>`;
  }

  private codexMarkup(): string {
    const c: CodexModel = this.model.codex;
    const img = this.img();
    const archives = c.archives
      .map(
        (a) => `<article class="v2-codex-archive" data-testid="pause-archive-${esc(a.id)}">
          <div class="v2-codex-archive-ico">${iconHtml(img, 'ui:archive', 18)}</div>
          <div class="v2-codex-archive-main">
            <div class="v2-codex-k"><span>第 ${a.chapter} 章</span><em>${esc(a.source)}</em></div>
            <h5>${esc(a.title)}</h5>
            <span class="v2-codex-id">${esc(a.id)}</span>
          </div>
          <button type="button" class="v2-btn v2-btn-sm v2-btn-ghost v2-codex-open" data-archive="${esc(a.id)}" data-testid="pause-open-archive-${esc(a.id)}">${iconHtml(img, 'ui:archive', 13)}<span>打开档案</span></button>
        </article>`,
      )
      .join('');
    const logs = c.logs.length
      ? c.logs
          .map(
            (l) => `<details class="v2-log-entry">
              <summary><span class="v2-log-k">日志 · 第 ${l.chapter} 章</span><b>${esc(l.title)}</b><em>展开阅读</em></summary>
              <div class="v2-log-body">${l.body.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
            </details>`,
          )
          .join('')
      : '<p class="v2-empty">尚未拾取任何可选日志。留意探索中的文件与终端。</p>';
    const endings = c.endings
      .map(
        (e) => `<div class="v2-ending-stub ${e.unlocked ? 'is-unlocked' : 'is-locked'}" data-testid="pause-ending-${esc(e.key)}">
          <span class="v2-ending-stub-ico">${iconHtml(img, e.unlocked ? 'ui:objective' : 'ui:night', 16)}</span>
          <span class="v2-ending-stub-t">${esc(e.title)}</span>
          <em>${esc(e.character)} · ${e.tier === 'dawn' ? '黎明' : '幸存者'}</em>
          <span class="v2-ending-stub-state">${e.unlocked ? '已解锁' : '未解锁'}</span>
        </div>`,
      )
      .join('');
    const npcs = c.npcs
      .map(
        (n) => `<div class="v2-npc-row" data-testid="pause-npc-${esc(n.id)}">
          <span class="v2-npc-avatar">${portraitHtml(img[`portrait:${n.id}`], n.name, '', n.name)}</span>
          <div><b>${esc(n.name)}</b><em>${esc(n.role)}</em>${n.note ? `<p>${esc(n.note)}</p>` : ''}</div>
          <span class="v2-npc-state">${esc(n.status)}</span>
        </div>`,
      )
      .join('');
    return `
      <div class="v2-pane v2-pane-codex">
        <div class="v2-pane-head"><div class="v2-eyebrow">CODEX & ARCHIVES · 图鉴档案</div><h3>园区档案与行动记录</h3></div>
        <section class="v2-codex-sec">
          <div class="v2-codex-sec-head"><h4>${iconHtml(img, 'ui:archive', 15)}园区档案</h4><span>共 ${c.archives.length} 份 · 支持全文朗读</span></div>
          <div class="v2-codex-archives">${archives}</div>
        </section>
        <section class="v2-codex-sec">
          <div class="v2-codex-sec-head"><h4>${iconHtml(img, 'ui:archive', 15)}可选日志</h4><span>已拾取 ${c.logs.length} 份</span></div>
          <div class="v2-logs">${logs}</div>
        </section>
        <section class="v2-codex-sec">
          <div class="v2-codex-sec-head"><h4>${iconHtml(img, 'ui:objective', 15)}结局收集</h4><span>已解锁 ${c.endings.filter((e) => e.unlocked).length} / ${c.endings.length}</span></div>
          <div class="v2-ending-grid">${endings}</div>
        </section>
        <section class="v2-codex-sec">
          <div class="v2-codex-sec-head"><h4>${iconHtml(img, 'ui:quest', 15)}幸存者</h4><span>岛上其他的人</span></div>
          <div class="v2-npcs">${npcs}</div>
        </section>
      </div>`;
  }

  private inventoryMarkup(): string {
    const inv: InventoryModel = this.model.inventory;
    const img = this.img();
    const weapons = inv.weapons
      .map(
        (w) => `<div class="v2-inv-weapon ${w.equipped ? 'is-equipped' : ''}">
          <span class="v2-inv-ico">${iconHtml(img, w.icon, 26)}</span>
          <div><b>${esc(w.name)}</b><span>${esc(w.detail)}</span></div>
          ${w.equipped ? '<em class="v2-inv-eq">当前装备</em>' : ''}
        </div>`,
      )
      .join('');
    const ammo = inv.ammo
      .map((a) => `<div class="v2-inv-ammo">${iconHtml(img, a.icon, 18)}<span>${esc(a.name)}</span><b>${a.count}</b></div>`)
      .join('');
    const consumables = inv.consumables
      .map(
        (c) => `<div class="v2-inv-item ${c.count > 0 ? '' : 'is-empty'}">
          <span class="v2-inv-ico">${iconHtml(img, c.icon, 24)}</span>
          <div><b>${esc(c.name)}<em>×${c.count}</em></b><span>${esc(c.desc)}</span></div>
        </div>`,
      )
      .join('');
    const materials = inv.materials
      .map(
        (m) => `<div class="v2-inv-item ${m.count > 0 ? '' : 'is-empty'}">
          <span class="v2-inv-ico">${iconHtml(img, m.icon, 24)}</span>
          <div><b>${esc(m.name)}<em>×${m.count}</em></b><span>${esc(m.desc)}</span></div>
        </div>`,
      )
      .join('');
    return `
      <div class="v2-pane v2-pane-inv">
        <div class="v2-pane-head"><div class="v2-eyebrow">INVENTORY · 背包</div><h3>装备、消耗品与材料</h3></div>
        <div class="v2-inv-top">
          <section class="v2-inv-sec"><div class="v2-codex-sec-head"><h4>${iconHtml(img, 'weapon:pistol', 15)}武器与工具</h4><span>${inv.weapons.length} 件</span></div><div class="v2-inv-weapons">${weapons}</div></section>
          <section class="v2-inv-sec v2-inv-side">
            <div class="v2-codex-sec-head"><h4>${iconHtml(img, 'ui:syringe', 15)}应急针</h4><span>${inv.syringes.current} / ${inv.syringes.cap}</span></div>
            <div class="v2-syr-big"><span class="v2-syr-big-ico">${iconHtml(img, 'ui:syringe', 26)}</span><div><b>${inv.syringes.current} <em>/ ${inv.syringes.cap}</em></b><span>生命归零时自动消耗，在最近安全屋醒来；硬核难度无应急针。</span></div></div>
            <div class="v2-codex-sec-head"><h4>${iconHtml(img, 'ammo:pistol', 15)}弹药备量</h4></div>
            <div class="v2-inv-ammo-grid">${ammo}</div>
          </section>
        </div>
        <section class="v2-inv-sec"><div class="v2-codex-sec-head"><h4>${iconHtml(img, 'item:medkit', 15)}消耗品</h4><span>上限 3 的医疗包等</span></div><div class="v2-inv-grid">${consumables}</div></section>
        <section class="v2-inv-sec"><div class="v2-codex-sec-head"><h4>${iconHtml(img, 'material:metal', 15)}制作材料</h4><span>用于安全屋升级与制作</span></div><div class="v2-inv-grid">${materials}</div></section>
      </div>`;
  }

  private settingsMarkup(): string {
    const s = this.host.settings;
    const img = this.img();
    const pct = Math.round((s.volume ?? 0.8) * 100);
    return `
      <div class="v2-pane v2-pane-settings">
        <div class="v2-pane-head"><div class="v2-eyebrow">SETTINGS · 设置</div><h3>声音、配音与操作</h3></div>
        <div class="v2-settings">
          <div class="v2-set-row">
            <div class="v2-set-label"><span class="v2-set-ico">${iconHtml(img, 'ui:radio', 18)}</span><div><b>主音量</b><em>MASTER VOLUME · ${pct}%</em></div></div>
            <div class="v2-set-control v2-set-volume">
              <input type="range" min="0" max="100" step="1" value="${pct}" data-set="volume" data-testid="pause-setting-volume" aria-label="主音量" />
              <span class="v2-set-val" data-set-val="volume">${pct}%</span>
            </div>
          </div>
          <div class="v2-set-row">
            <div class="v2-set-label"><span class="v2-set-ico">${iconHtml(img, s.muted ? 'ui:storm' : 'ui:radio', 18)}</span><div><b>静音</b><em>MUTE ALL AUDIO</em></div></div>
            <div class="v2-set-control">
              <button type="button" class="v2-switch ${s.muted ? 'is-on' : ''}" data-set-toggle="muted" data-testid="pause-setting-mute" aria-pressed="${!!s.muted}"><span></span><em>${s.muted ? '已静音' : '声音开启'}</em></button>
            </div>
          </div>
          <div class="v2-set-row">
            <div class="v2-set-label"><span class="v2-set-ico">${iconHtml(img, 'ui:radio', 18)}</span><div><b>AI 配音</b><em>VOICE-OVER · 旁白 / 档案 / 结局 / 对话</em></div></div>
            <div class="v2-set-control">
              <button type="button" class="v2-switch ${s.voiceEnabled !== false ? 'is-on' : ''}" data-set-toggle="voiceEnabled" data-testid="pause-setting-voice" aria-pressed="${s.voiceEnabled !== false}"><span></span><em>${s.voiceEnabled !== false ? '配音开启' : '配音关闭'}</em></button>
            </div>
          </div>
          <div class="v2-set-row">
            <div class="v2-set-label"><span class="v2-set-ico">${iconHtml(img, 'ui:objective', 18)}</span><div><b>瞄准辅助</b><em>AIM ASSIST · 小角度吸附 / 纯键盘自动锁定</em></div></div>
            <div class="v2-set-control">
              <button type="button" class="v2-switch ${s.aimAssist !== false ? 'is-on' : ''}" data-set-toggle="aimAssist" data-testid="pause-setting-aimassist" aria-pressed="${s.aimAssist !== false}"><span></span><em>${s.aimAssist !== false ? '辅助开启' : '辅助关闭'}</em></button>
            </div>
          </div>
        </div>
        <p class="v2-set-note">${iconHtml(img, 'ui:save', 13)}设置即时生效并写入本地存档；关闭配音后，标题、暂停、档案与结局中的朗读按钮会同步显示「配音已关闭」。</p>
        <div class="v2-set-about">
          <span>${iconHtml(img, 'ui:archive', 14)}全部人声为构建期 Edge TTS AI 合成（非真人）；运行时零外部请求。</span>
          <span>16+ 写实生存惊悚 · 含枪击、伤口、恐龙死亡演出。</span>
        </div>
      </div>`;
  }

  private syncMap(): void {
    if (this.tab !== 'map') return;
    const canvas = this.el.querySelector<HTMLCanvasElement>('[data-ref="mapCanvas"]');
    if (!canvas) return;
    this.map.dispose();
    this.map.onDrawn = (pct) => {
      const el = this.el.querySelector('[data-map-explored]');
      if (el) el.textContent = `${pct}%`;
    };
    this.map.mount(canvas, this.model.map);
  }

  /** Called by the App right after mounting so the default map tab paints immediately. */
  syncMapNow(): void {
    this.syncMap();
  }

  private bind(): void {
    this.el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      const tab = t.closest<HTMLElement>('[data-tab]');
      if (tab) {
        const next = tab.dataset.tab as PauseTab;
        if (next && next !== this.tab) {
          this.tab = next;
          this.map.dispose();
          this.rerender();
        }
        return;
      }
      const track = t.closest<HTMLElement>('[data-track]');
      if (track) {
        const id = track.dataset.track || null;
        this.host.hooks.onTrackQuest(id);
        return;
      }
      const arch = t.closest<HTMLElement>('[data-archive]');
      if (arch) {
        const id = arch.dataset.archive;
        if (id) this.host.hooks.onOpenArchive(id);
        return;
      }
      const setToggle = t.closest<HTMLElement>('[data-set-toggle]');
      if (setToggle) {
        const key = setToggle.dataset.setToggle as 'muted' | 'voiceEnabled' | 'aimAssist';
        const cur = this.host.settings;
        const next = key === 'muted' ? !cur.muted : key === 'voiceEnabled' ? cur.voiceEnabled === false : cur.aimAssist === false;
        this.host.applySettings({ [key]: next });
        if (key === 'voiceEnabled' && !next) this.host.hooks.onVoiceStop();
        // main updates pause via updatePause; re-render locally too for instant feedback
        this.el.querySelectorAll<HTMLElement>('[data-set-toggle]').forEach((b) => {
          if (b.dataset.setToggle === key) {
            b.classList.toggle('is-on', next);
            b.setAttribute('aria-pressed', String(next));
            const em = b.querySelector('em');
            if (em) em.textContent = key === 'muted' ? (next ? '已静音' : '声音开启') : key === 'voiceEnabled' ? (next ? '配音开启' : '配音关闭') : (next ? '辅助开启' : '辅助关闭');
          }
        });
        return;
      }
      const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
      if (act === 'close-x' && performance.now() - this.openedAt < 300) return;
      if (act === 'resume' || act === 'close-x') this.host.hooks.onResume();
      else if (act === 'quit') {
        this.confirmQuit = true;
        this.rerender();
      } else if (act === 'quit-cancel') {
        this.confirmQuit = false;
        this.rerender();
      } else if (act === 'quit-confirm') {
        this.confirmQuit = false;
        this.host.hooks.onQuitToTitle();
      }
    });

    this.el.addEventListener('input', (e) => {
      const t = e.target as HTMLInputElement | null;
      if (!t || t.dataset.set !== 'volume') return;
      const v = Math.max(0, Math.min(100, Number(t.value) || 0));
      const valEl = this.el.querySelector<HTMLElement>('[data-set-val="volume"]');
      if (valEl) valEl.textContent = `${Math.round(v)}%`;
      const label = t.closest('.v2-set-row')?.querySelector('.v2-set-label em');
      if (label) label.textContent = `MASTER VOLUME · ${Math.round(v)}%`;
      this.host.applySettings({ volume: v / 100 });
    });
  }

  private rerender(): void {
    const oldScroll = this.el.querySelector<HTMLElement>('[data-testid="pause-content"]');
    const scrollTop = oldScroll?.scrollTop ?? 0;
    this.el.innerHTML = this.markup();
    const newScroll = this.el.querySelector<HTMLElement>('[data-testid="pause-content"]');
    if (newScroll) newScroll.scrollTop = scrollTop;
    this.syncMap();
  }

  /** Refresh from App (`updatePause`) while preserving tab & scroll. */
  update(model: PauseModel): void {
    this.model = model;
    // Don't rebuild while the user drags the volume slider (main triggers updatePause on each input).
    const active = document.activeElement as HTMLElement | null;
    if (this.tab === 'settings' && active && active.dataset?.set === 'volume' && this.el.contains(active)) return;
    if (this.tab === 'map') this.map.dispose();
    this.rerender();
  }

  handleKey(e: KeyboardEvent): boolean {
    if (e.key !== 'Escape') return false;
    if (this.confirmQuit) {
      this.confirmQuit = false;
      this.rerender();
      return true;
    }
    this.host.hooks.onResume();
    return true;
  }

  dispose(): void {
    this.map.dispose();
  }
}

/* ---------------------------------- Base --------------------------------- */

type BaseTab = 'actions' | 'upgrades' | 'craft';

export class BaseScreen implements ScreenController {
  readonly el: HTMLElement;
  private tab: BaseTab = 'actions';

  constructor(private readonly host: ScreenHost, private model: BaseModel) {
    this.el = document.createElement('div');
    this.el.className = 'v2-screen v2-overlay-screen v2-base';
    this.el.dataset.testid = 'base-screen';
    this.el.innerHTML = this.markup();
    this.bind();
  }

  private img(): ScreenHost['images'] {
    return this.host.images;
  }

  private markup(): string {
    const m = this.model;
    const img = this.img();
    const tabs = [
      tabBtn('actions', 'ui:save', '行动与补给', this.tab === 'actions', 'base-tab-actions'),
      tabBtn('upgrades', 'ui:save', `设施升级`, this.tab === 'upgrades', 'base-tab-upgrades', `${m.upgrades.filter((u) => u.level > 0).length}/${m.upgrades.length}`),
      tabBtn('craft', 'item:medkit', '制作台', this.tab === 'craft', 'base-tab-craft', String(m.actions.workbenchLevel)),
    ].join('');
    const mats = MATERIAL_ORDER.map(
      (id) => `<span class="v2-mat-chip" data-testid="base-mat-${id}">${iconHtml(img, `material:${id}`, 16)}<b>${esc(MATERIAL_LABEL[id])}</b><em>${m.materials[id] ?? 0}</em></span>`,
    ).join('');
    return `
      <div class="v2-overlay-scrim" aria-hidden="true"></div>
      <div class="v2-board v2-base-board" role="dialog" aria-modal="true" aria-label="安全屋">
        <header class="v2-board-head v2-base-head">
          <div class="v2-board-title">
            <div class="v2-eyebrow"><span class="v2-kline"></span>SAFEHOUSE · 安全屋</div>
            <h2>${esc(m.safehouse.name)}</h2>
          </div>
          <div class="v2-base-sub">
            <span>${iconHtml(img, 'ui:map', 13)}第 ${m.safehouse.chapter} 章 · ${esc(m.safehouse.regionTitle)}</span>
            ${m.safehouse.npc ? `<span class="v2-base-npc" data-testid="base-npc">${iconHtml(img, 'ui:quest', 13)}驻留：${esc(m.safehouse.npc.name)}（${esc(m.safehouse.npc.role)}）· ${esc(m.safehouse.npc.bonus)}</span>` : ''}
          </div>
          <div class="v2-board-head-actions">
            <button type="button" class="v2-btn v2-btn-primary" data-base-act="close" data-act="close" data-testid="base-close">${iconHtml(img, 'ui:exit', 15)}<span>离开安全屋</span><em>ESC</em></button>
          </div>
        </header>
        <div class="v2-base-strip">
          <div class="v2-base-mats">${mats}</div>
          <div class="v2-base-counts">
            <span class="v2-base-count">${iconHtml(img, 'ui:syringe', 14)}<b>应急针</b><em>${m.syringes.current} / ${m.syringes.cap}</em></span>
            <span class="v2-base-count">${iconHtml(img, 'item:medkit', 14)}<b>医疗包</b><em>${m.counts.medkits}</em></span>
            <span class="v2-base-count">${iconHtml(img, 'item:battery', 14)}<b>电池</b><em>${m.counts.batteries}</em></span>
            <span class="v2-base-count">${iconHtml(img, 'item:decoy', 14)}<b>诱饵</b><em>${m.counts.decoys}</em></span>
            <span class="v2-base-count">${iconHtml(img, 'item:trap', 14)}<b>陷阱</b><em>${m.counts.traps}</em></span>
            <span class="v2-base-count">${iconHtml(img, 'item:part_barricade', 14)}<b>路障部件</b><em>${m.counts.part_barricade}</em></span>
            <span class="v2-base-count">${iconHtml(img, 'item:part_light', 14)}<b>照明部件</b><em>${m.counts.part_light}</em></span>
          </div>
        </div>
        <div class="v2-base-tabs" role="tablist">${tabs}</div>
        <section class="v2-base-content v2-scroll" data-testid="base-content">${this.tabMarkup()}</section>
        ${m.note ? `<footer class="v2-base-foot"><span>${iconHtml(img, 'ui:quest', 13)}${esc(m.note)}</span><span>进度已自动同步到本地存档</span></footer>` : ''}
      </div>`;
  }

  private tabMarkup(): string {
    if (this.tab === 'actions') return this.actionsMarkup();
    if (this.tab === 'upgrades') return this.upgradesMarkup();
    return this.craftMarkup();
  }

  private actionsMarkup(): string {
    const m = this.model;
    const img = this.img();
    const a = m.actions;
    const waits = a.waitOptions
      .map(
        (w) => `<button type="button" class="v2-base-action v2-wait-btn" data-wait="${w.to}" data-testid="base-wait-${w.to}" ${w.available ? '' : 'disabled'} title="${esc(w.reason ?? '')}">
          <span class="v2-base-act-ico">${iconHtml(img, w.to === 'dusk' ? 'ui:clock' : 'ui:night', 22)}</span>
          <span class="v2-base-act-main"><b>${esc(w.label)}</b><em>${w.available ? 'WAIT' : esc(w.reason ?? '当前不可用')}</em></span>
        </button>`,
      )
      .join('');
    return `
      <div class="v2-pane v2-pane-base-actions">
        <div class="v2-base-grid">
          <article class="v2-base-card is-key">
            <div class="v2-base-card-head"><span class="v2-base-ico">${iconHtml(img, 'ui:save', 24)}</span><div><div class="v2-eyebrow">REST</div><h4>休息</h4></div><span class="v2-tag">${a.canRest ? '可用' : '不可用'}</span></div>
            <p>${esc(a.restEffect)}</p>
            <button type="button" class="v2-btn v2-btn-primary" data-base-act="rest" data-testid="base-rest" ${a.canRest ? '' : 'disabled'}>${iconHtml(img, 'ui:night', 15)}<span>休息并恢复</span></button>
          </article>
          <article class="v2-base-card">
            <div class="v2-base-card-head"><span class="v2-base-ico">${iconHtml(img, 'ui:save', 24)}</span><div><div class="v2-eyebrow">SAVE</div><h4>保存进度</h4></div><span class="v2-tag is-ok">${a.canSave ? '可用' : '不可用'}</span></div>
            <p>把当前行动记录写入本地存档（角色槽）。刷新页面后可从此处继续。</p>
            <button type="button" class="v2-btn v2-btn-ghost" data-base-act="save" data-testid="base-save" ${a.canSave ? '' : 'disabled'}>${iconHtml(img, 'ui:save', 15)}<span>立即保存</span></button>
          </article>
          <article class="v2-base-card ${a.canResupply ? '' : 'is-dim'}">
            <div class="v2-base-card-head"><span class="v2-base-ico">${iconHtml(img, 'ui:archive', 24)}</span><div><div class="v2-eyebrow">RESUPPLY</div><h4>领取补给</h4></div><span class="v2-tag ${a.canResupply ? 'is-ok' : 'is-off'}">${a.canResupply ? '可领取' : '已领取'}</span></div>
            <p>${esc(a.resupplyLabel)}${a.resupplyReason ? ` <em class="v2-reason">${esc(a.resupplyReason)}</em>` : ''}</p>
            <button type="button" class="v2-btn ${a.canResupply ? 'v2-btn-primary' : 'v2-btn-ghost'}" data-base-act="resupply" data-testid="base-resupply" ${a.canResupply ? '' : 'disabled'}>${iconHtml(img, 'ui:archive', 15)}<span>${a.canResupply ? '领取补给' : '本阶段已补给'}</span></button>
          </article>
          <article class="v2-base-card">
            <div class="v2-base-card-head"><span class="v2-base-ico">${iconHtml(img, 'ui:clock', 24)}</span><div><div class="v2-eyebrow">WAIT</div><h4>等待天色变化</h4></div><span class="v2-tag">${waits ? '需要床铺' : '不可用'}</span></div>
            <p>在安全屋等到黄昏或天亮：夜色会改变恐龙的活动，也会刷新部分事件与补给。等待期间不会消耗物资。</p>
            <div class="v2-wait-row">${waits || '<span class="v2-empty">需要床铺 L2 才能等待至指定时段。</span>'}</div>
          </article>
        </div>
        <div class="v2-base-tipbox">
          <span class="v2-base-tip-ico">${iconHtml(img, 'ui:objective', 16)}</span>
          <div><b>安全屋规则</b><span>每次补给在推进章节或天色变化后刷新；休息与操作安全屋会自动存档；升级与制作即时生效。离开安全屋不会自动保存。</span></div>
        </div>
      </div>`;
  }

  private upgradesMarkup(): string {
    const m = this.model;
    const img = this.img();
    const cards = m.upgrades
      .map((u) => {
        const pips = Array.from({ length: u.maxLevel }, (_, i) => `<i class="${i < u.level ? 'is-on' : ''}"></i>`).join('');
        const next = u.next;
        const can = !!next && next.canAfford;
        const btn = next
          ? `<button type="button" class="v2-btn v2-btn-sm ${can ? 'v2-btn-primary' : 'v2-btn-ghost'}" data-upgrade="${u.id}" data-testid="base-upgrade-${u.id}" ${can ? '' : 'disabled'} title="${esc(next.reason ?? '')}">${iconHtml(img, 'upgrade:' + u.id, 14)}<span>升级至 L${u.level + 1}</span></button>`
          : `<span class="v2-tag is-ok">已满级</span>`;
        return `
          <article class="v2-upgrade-card ${u.level > 0 ? 'is-owned' : ''}" data-testid="base-upgrade-card-${u.id}">
            <div class="v2-upgrade-head">
              <span class="v2-upgrade-ico">${iconHtml(img, u.icon, 26)}</span>
              <div class="v2-upgrade-title"><h4>${esc(u.name)}</h4><div class="v2-pips" aria-label="等级 ${u.level} / ${u.maxLevel}">${pips}<em>L${u.level} / ${u.maxLevel}</em></div></div>
              ${btn}
            </div>
            <p class="v2-upgrade-desc">${esc(u.desc)}</p>
            ${u.currentEffect ? `<div class="v2-upgrade-cur"><b>当前效果</b><span>${esc(u.currentEffect)}</span></div>` : ''}
            ${next ? `<div class="v2-upgrade-next">
              <div class="v2-upgrade-next-k"><b>下一级 L${u.level + 1}</b><span>${esc(next.effect)}</span></div>
              <div class="v2-upgrade-cost">${costMarkup(next.cost, m.materials)}</div>
              ${next.reason ? `<div class="v2-reason">${esc(next.reason)}</div>` : ''}
            </div>` : '<div class="v2-upgrade-max">该设施已达到最高等级。</div>'}
          </article>`;
      })
      .join('');
    return `
      <div class="v2-pane v2-pane-base-upgrades">
        <div class="v2-base-tabhead"><div><div class="v2-eyebrow">FACILITIES · 设施升级</div><h3>加固这间安全屋</h3></div><span class="v2-base-tabnote">${iconHtml(img, 'ui:save', 13)}升级消耗材料与部件，即时生效；工作台 L3 提供材料折扣。</span></div>
        <div class="v2-upgrade-list">${cards}</div>
      </div>`;
  }

  private craftMarkup(): string {
    const m = this.model;
    const img = this.img();
    const cards = m.recipes
      .map((r) => {
        const can = r.canCraft;
        return `
          <article class="v2-recipe-card ${can ? '' : 'is-dim'}" data-testid="base-recipe-${r.id}">
            <div class="v2-recipe-head">
              <span class="v2-recipe-ico">${iconHtml(img, r.icon, 24)}</span>
              <div><h4>${esc(r.name)}</h4><em>${esc(r.outputLabel)}</em></div>
              <button type="button" class="v2-btn v2-btn-sm ${can ? 'v2-btn-primary' : 'v2-btn-ghost'}" data-craft="${esc(r.id)}" data-testid="base-craft-${esc(r.id)}" ${can ? '' : 'disabled'} title="${esc(r.reason ?? '')}">${iconHtml(img, 'upgrade:workbench', 14)}<span>制作</span></button>
            </div>
            <p>${esc(r.desc)}</p>
            <div class="v2-upgrade-cost">${chipsFromMaterials(r.cost, m.materials)}</div>
            ${r.reason ? `<div class="v2-reason">${esc(r.reason)}</div>` : ''}
          </article>`;
      })
      .join('');
    return `
      <div class="v2-pane v2-pane-base-craft">
        <div class="v2-base-tabhead"><div><div class="v2-eyebrow">WORKBENCH · 制作台</div><h3>制作消耗品与部件</h3></div><span class="v2-base-tabnote">${iconHtml(img, 'upgrade:workbench', 14)}工作台等级 L${m.actions.workbenchLevel} · ${m.actions.workbenchLevel <= 0 ? '需先升级工作台 L1' : m.actions.workbenchLevel === 1 ? '已解锁基础配方' : '已解锁高级配方'}</span></div>
        <div class="v2-recipe-list">${cards}</div>
      </div>`;
  }

  private bind(): void {
    this.el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      const tab = t.closest<HTMLElement>('[data-tab]');
      if (tab) {
        const next = tab.dataset.tab as BaseTab;
        if (next && next !== this.tab) {
          this.tab = next;
          this.rerender();
        }
        return;
      }
      const act = t.closest<HTMLElement>('[data-base-act]')?.dataset.baseAct ?? (t.closest<HTMLElement>('[data-act="close"]') ? 'close' : undefined);
      if (act === 'rest') this.host.hooks.onBaseAction({ type: 'rest' });
      else if (act === 'save') this.host.hooks.onBaseAction({ type: 'save' });
      else if (act === 'resupply') this.host.hooks.onBaseAction({ type: 'resupply' });
      else if (act === 'close') this.host.hooks.onBaseAction({ type: 'close' });
      const wait = t.closest<HTMLElement>('[data-wait]')?.dataset.wait;
      if (wait === 'dusk' || wait === 'dawn') this.host.hooks.onBaseAction({ type: 'wait', to: wait });
      const up = t.closest<HTMLElement>('[data-upgrade]')?.dataset.upgrade as UpgradeId | undefined;
      if (up) this.host.hooks.onBaseAction({ type: 'upgrade', upgradeId: up });
      const craft = t.closest<HTMLElement>('[data-craft]')?.dataset.craft;
      if (craft) this.host.hooks.onBaseAction({ type: 'craft', recipeId: craft });
    });
  }

  private rerender(): void {
    const old = this.el.querySelector<HTMLElement>('[data-testid="base-content"]');
    const top = old?.scrollTop ?? 0;
    this.el.innerHTML = this.markup();
    const nw = this.el.querySelector<HTMLElement>('[data-testid="base-content"]');
    if (nw) nw.scrollTop = top;
  }

  update(model: BaseModel): void {
    this.model = model;
    this.rerender();
  }

  handleKey(e: KeyboardEvent): boolean {
    if (e.key === 'Escape') {
      this.host.hooks.onBaseAction({ type: 'close' });
      return true;
    }
    return false;
  }
}

/* -------------------------------- Archive -------------------------------- */

export class ArchiveScreen implements ScreenController {
  readonly el: HTMLElement;
  private voicePlaying = false;
  private voiceKey: string | null = null;
  private pending = false;
  private pendingTimer = 0;
  private localStop = false;

  constructor(private readonly host: ScreenHost, private model: ArchiveModel) {
    this.el = document.createElement('div');
    this.el.className = 'v2-screen v2-overlay-screen v2-archive';
    this.el.dataset.testid = 'archive-screen';
    this.el.innerHTML = this.markup();
    this.bind();
  }

  private get voiceEnabled(): boolean {
    return this.model.voiceEnabled !== false && this.host.settings.voiceEnabled !== false;
  }

  private keyMatches(key: string | null | undefined): boolean {
    if (key == null) return true;
    const id = this.model.id;
    const vk = this.model.voiceKey;
    return key === vk || key === id || key === `archive:${id}` || key === `archive:${vk}` || key === `archive:${vk.replace(/^archive:/, '')}`;
  }

  private isActive(): boolean {
    if (!this.voiceEnabled) return false;
    if (this.pending) return true;
    if (!this.voicePlaying || this.localStop) return false;
    return this.keyMatches(this.voiceKey);
  }

  private markup(): string {
    const m = this.model;
    const img = this.host.images;
    return `
      <div class="v2-overlay-scrim v2-archive-scrim" data-archive-dismiss></div>
      <div class="v2-archive-panel" role="dialog" aria-modal="true" aria-label="园区档案：${esc(m.title)}">
        <header class="v2-archive-head">
          <div class="v2-archive-brand">
            <span class="v2-archive-emblem">${img['emblem'] ? `<img src="${esc(img['emblem'])}" alt="" draggable="false" />` : iconHtml(img, 'ui:archive', 24)}</span>
            <div><div class="v2-eyebrow">PARK ARCHIVE · 园区档案</div><span>NUBLAR ISLAND · INGEN · 内部传阅</span></div>
          </div>
          <button type="button" class="v2-icon-btn v2-archive-close-x" data-testid="archive-close" data-archive-dismiss aria-label="关闭档案">${iconHtml(img, 'ui:exit', 20)}</button>
        </header>
        <div class="v2-archive-body v2-scroll" data-testid="archive-body">
          <div class="v2-archive-meta"><span class="v2-archive-ch">第 ${m.chapter} 章</span><span class="v2-archive-src">${esc(m.source)}</span><span class="v2-archive-id">${esc(m.id)}</span></div>
          <h1 class="v2-archive-title">${esc(m.title)}</h1>
          <div class="v2-archive-rule" aria-hidden="true"></div>
          <div class="v2-archive-text">${m.body.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
          <div class="v2-archive-stamp" aria-hidden="true"><span>INGEN</span><em>RESTRICTED · 1993</em></div>
        </div>
        <footer class="v2-archive-foot">
          <button type="button" class="v2-btn v2-btn-ghost" data-testid="archive-back" data-archive-dismiss>${iconHtml(img, 'ui:exit', 15)}<span>关闭档案</span><em>ESC</em></button>
          <div class="v2-archive-voice-wrap">
            <span class="v2-archive-voice-note" data-testid="archive-voice-note" data-ref="note"></span>
            <button type="button" class="v2-btn v2-archive-voice-btn" data-testid="archive-voice" data-ref="voiceBtn"></button>
          </div>
        </footer>
      </div>`;
  }

  private ref<T extends HTMLElement = HTMLElement>(name: string): T {
    return this.el.querySelector<T>(`[data-ref="${name}"]`) as T;
  }

  private bind(): void {
    this.el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      if (t.closest('[data-testid="archive-voice"]')) {
        e.stopPropagation();
        this.onVoiceClick();
        return;
      }
      const dismiss = t.closest<HTMLElement>('[data-archive-dismiss]');
      if (dismiss && (dismiss.classList.contains('v2-archive-scrim') || dismiss.dataset.testid === 'archive-close' || dismiss.dataset.testid === 'archive-back')) {
        this.close();
      }
    });
  }

  private renderVoice(): void {
    const btn = this.ref<HTMLButtonElement>('voiceBtn');
    const note = this.ref('note');
    if (!btn) return;
    const enabled = this.voiceEnabled;
    const active = this.isActive();
    const state = !enabled ? 'off' : active ? 'playing' : 'idle';
    btn.disabled = !enabled;
    btn.classList.toggle('is-playing', active);
    btn.classList.toggle('is-off', !enabled);
    btn.setAttribute('aria-pressed', String(active));
    btn.dataset.state = state;
    btn.setAttribute('aria-label', !enabled ? '配音已关闭' : active ? '停止朗读档案' : '朗读档案');
    btn.innerHTML = !enabled
      ? `${iconHtml(this.host.images, 'ui:radio', 16)}<span>配音已关闭</span>`
      : active
        ? `${iconHtml(this.host.images, 'ui:radio', 16)}<span>停止朗读</span>`
        : `${iconHtml(this.host.images, 'ui:radio', 16)}<span>朗读档案</span>`;
    if (note) {
      note.textContent = !enabled ? '配音已关闭 · 可在暂停设置或标题页开启' : active ? '正在朗读档案全文…' : '点击朗读 · 由 AI 配音朗读全文';
      note.dataset.state = state;
    }
  }

  private onVoiceClick(): void {
    if (!this.voiceEnabled) return;
    if (this.isActive()) {
      this.stopVoice(true);
      return;
    }
    this.localStop = false;
    this.pending = true;
    this.clearPending();
    this.pendingTimer = window.setTimeout(() => {
      this.pendingTimer = 0;
      this.pending = false;
      this.renderVoice();
    }, 1600);
    this.host.hooks.onVoicePlay('archive', this.model.id);
    this.renderVoice();
  }

  private stopVoice(notify: boolean): void {
    const active = this.pending || this.voicePlaying || this.isActive();
    this.clearPending();
    this.localStop = true;
    if (notify && active) this.host.hooks.onVoiceStop();
    this.renderVoice();
  }

  private clearPending(): void {
    if (this.pendingTimer) {
      window.clearTimeout(this.pendingTimer);
      this.pendingTimer = 0;
    }
    this.pending = false;
  }

  private close(): void {
    if (this.isActive() || this.pending || this.voicePlaying) this.host.hooks.onVoiceStop();
    this.clearPending();
    this.host.hooks.onCloseArchive();
  }

  /** App voice listener → button state. */
  setVoicePlaying(playing: boolean, key?: string | null): void {
    this.voicePlaying = !!playing;
    this.voiceKey = key ?? null;
    this.localStop = false;
    this.clearPending();
    this.renderVoice();
  }

  refresh(): void {
    this.renderVoice();
  }

  handleKey(e: KeyboardEvent): boolean {
    if (e.key === 'Escape') {
      this.close();
      return true;
    }
    return false;
  }

  dispose(): void {
    this.clearPending();
  }
}
