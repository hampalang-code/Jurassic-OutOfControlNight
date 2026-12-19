/**
 * System overlays: loading, fatal error, toast stack, orientation hint and the
 * shared information modal (credits / field manual).
 */
import { CREDITS, FAN_DISCLAIMER, TITLE_COPY } from '../content';
import { SCREEN_ART } from '../art/screens';
import type { UiEnv } from './env';
import { esc, icon, qs, setText } from './dom';

/* ------------------------------------------------------------------ */
/* Loading                                                             */
/* ------------------------------------------------------------------ */

export class LoadingView {
  readonly root: HTMLDivElement;
  private textEl: HTMLElement;

  constructor(stage: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'ui-loading ui-layer';
    this.root.dataset.testid = 'loading-screen';
    this.root.hidden = true;
    this.root.setAttribute('role', 'status');
    this.root.setAttribute('aria-live', 'polite');
    this.root.innerHTML = `
      <div class="ui-loading-rain" aria-hidden="true"></div>
      <div class="ui-loading-vignette" aria-hidden="true"></div>
      <div class="ui-loading-grain" aria-hidden="true"></div>
      <div class="ui-loading-inner">
        <div class="ui-loading-emblem" aria-hidden="true">${SCREEN_ART.emblemSvg}</div>
        <div class="ui-loading-title">${esc(TITLE_COPY.title)}</div>
        <div class="ui-loading-en">${esc(TITLE_COPY.enTitle)}</div>
        <div class="ui-loading-bar" aria-hidden="true"><i></i></div>
        <div class="ui-loading-text">正在进入园区…</div>
        <div class="ui-loading-sub">NUBLAR ISLAND · 06 / 11 / 1993</div>
      </div>
    `;
    this.textEl = qs(this.root, '.ui-loading-text');
    stage.appendChild(this.root);
  }

  show(text?: string): void {
    setText(this.textEl, text && text.trim() ? text.trim() : '正在进入园区…');
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }

  destroy(): void {
    this.root.remove();
  }
}

/* ------------------------------------------------------------------ */
/* Fatal                                                               */
/* ------------------------------------------------------------------ */

export class FatalView {
  readonly root: HTMLDivElement;
  private msgEl: HTMLElement;

  constructor(stage: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'ui-fatal ui-layer';
    this.root.dataset.testid = 'fatal-screen';
    this.root.hidden = true;
    this.root.setAttribute('role', 'alertdialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.innerHTML = `
      <div class="ui-fatal-rain" aria-hidden="true"></div>
      <div class="ui-fatal-vignette" aria-hidden="true"></div>
      <div class="ui-fatal-panel">
        <div class="ui-fatal-signal" aria-hidden="true"><i></i><span>SIGNAL LOST</span><i></i></div>
        <div class="ui-fatal-icon" aria-hidden="true">${icon('warning', 42)}</div>
        <h1 class="ui-fatal-title">信号中断</h1>
        <div class="ui-fatal-en">THE PARK HAS GONE DARK</div>
        <p class="ui-fatal-msg"></p>
        <p class="ui-fatal-hint">园区系统未能启动。请检查浏览器 WebGL 支持后重新载入。</p>
        <button type="button" class="ui-btn ui-btn-primary ui-fatal-reload" data-testid="fatal-reload">
          ${icon('restart', 18)}<span>重新载入</span>
        </button>
        <div class="ui-fatal-foot">NUBLAR ISLAND · EMERGENCY PROTOCOL 07</div>
      </div>
    `;
    this.msgEl = qs(this.root, '.ui-fatal-msg');
    qs<HTMLButtonElement>(this.root, '.ui-fatal-reload').addEventListener('click', () => {
      try {
        window.location.reload();
      } catch {
        /* ignore */
      }
    });
    stage.appendChild(this.root);
  }

  show(message: string): void {
    setText(this.msgEl, message || '发生未知错误，园区系统无法继续运行。');
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }

  destroy(): void {
    this.root.remove();
  }
}

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */

export type ToastKind = 'info' | 'success' | 'danger';

interface ToastEntry {
  el: HTMLElement;
  timers: number[];
}

export class ToastView {
  readonly root: HTMLDivElement;
  private entries: ToastEntry[] = [];

  constructor(stage: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'ui-toast-layer ui-layer';
    this.root.setAttribute('aria-live', 'polite');
    this.root.setAttribute('aria-atomic', 'false');
    this.root.hidden = false;
    stage.appendChild(this.root);
  }

  show(text: string, kind: ToastKind = 'info'): void {
    const clean = String(text ?? '').trim();
    if (!clean) return;
    const el = document.createElement('div');
    el.className = `ui-toast ui-toast-${kind}`;
    el.dataset.testid = 'toast';
    el.dataset.kind = kind;
    el.setAttribute('role', 'status');
    const ico = kind === 'success' ? 'check' : kind === 'danger' ? 'warning' : 'info';
    el.innerHTML = `<span class="ui-toast-ico">${icon(ico, 16)}</span><span class="ui-toast-text">${esc(clean)}</span>`;
    this.root.appendChild(el);
    const entry: ToastEntry = { el, timers: [] };
    this.entries.push(entry);
    // Keep the stack shallow so it never covers the HUD.
    while (this.entries.length > 4) {
      const old = this.entries.shift();
      if (old) this.removeEntry(old, true);
    }
    const t1 = window.setTimeout(() => {
      el.classList.add('is-leaving');
      const t2 = window.setTimeout(() => this.removeEntry(entry, false), 260);
      entry.timers.push(t2);
    }, 2800);
    entry.timers.push(t1);
  }

  private removeEntry(entry: ToastEntry, immediate: boolean): void {
    for (const t of entry.timers) window.clearTimeout(t);
    const idx = this.entries.indexOf(entry);
    if (idx >= 0) this.entries.splice(idx, 1);
    if (immediate) {
      entry.el.remove();
      return;
    }
    entry.el.classList.add('is-leaving');
    window.setTimeout(() => entry.el.remove(), 240);
  }

  clear(): void {
    for (const entry of [...this.entries]) this.removeEntry(entry, true);
    this.root.replaceChildren();
  }

  destroy(): void {
    this.clear();
    this.root.remove();
  }
}

/* ------------------------------------------------------------------ */
/* Orientation hint                                                    */
/* ------------------------------------------------------------------ */

export class OrientationView {
  readonly root: HTMLDivElement;
  private blocked = false;
  private readonly env: UiEnv;
  private readonly onChange: (blocked: boolean) => void;
  private readonly mq: MediaQueryList | null;
  private readonly onMqChange = (): void => this.refresh();
  private readonly onResize = (): void => this.refresh();

  constructor(stage: HTMLElement, env: UiEnv, onChange: (blocked: boolean) => void) {
    this.env = env;
    this.onChange = onChange;
    this.mq = typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null;
    this.root = document.createElement('div');
    this.root.className = 'ui-orientation ui-layer';
    this.root.dataset.testid = 'orientation-hint';
    this.root.setAttribute('role', 'alertdialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '请横屏游玩');
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="ui-orientation-scrim" aria-hidden="true"></div>
      <div class="ui-orientation-rain" aria-hidden="true"></div>
      <div class="ui-orientation-panel">
        <div class="ui-orientation-phone" aria-hidden="true">
          <div class="ui-orientation-device"><i></i></div>
          <div class="ui-orientation-ring">${icon('rotate', 30)}</div>
        </div>
        <div class="ui-kicker">ROTATE YOUR DEVICE</div>
        <h1 class="ui-orientation-title">请横屏游玩</h1>
        <div class="ui-orientation-en">LANDSCAPE MODE REQUIRED</div>
        <p class="ui-orientation-text">旋转设备，以横屏进入努布拉岛。</p>
        <p class="ui-orientation-sub">横屏可获得完整的视野与触控操作</p>
      </div>
    `;
    stage.appendChild(this.root);
    window.addEventListener('resize', this.onResize, { passive: true });
    window.addEventListener('orientationchange', this.onResize, { passive: true });
    if (this.mq) {
      if (typeof this.mq.addEventListener === 'function') this.mq.addEventListener('change', this.onMqChange);
      else if (typeof this.mq.addListener === 'function') this.mq.addListener(this.onMqChange);
    }
    this.refresh(false);
  }

  private forcedTouch(): boolean {
    try {
      return new URLSearchParams(window.location.search).get('touch') === '1';
    } catch {
      return false;
    }
  }

  private shouldBlock(): boolean {
    const portrait = window.innerHeight > window.innerWidth;
    if (!portrait) return false;
    const touchLike = this.forcedTouch() || this.env.isTouch() || (this.mq ? this.mq.matches : false);
    const narrow = window.innerWidth <= 640;
    return touchLike || narrow;
  }

  private refresh(notify = true): void {
    const blocked = this.shouldBlock();
    if (blocked === this.blocked) return;
    this.blocked = blocked;
    this.root.hidden = !blocked;
    if (notify) {
      this.env.hooks.onOrientationBlocked?.(blocked);
      this.onChange(blocked);
    } else {
      if (blocked) this.env.hooks.onOrientationBlocked?.(true);
      this.onChange(blocked);
    }
  }

  isBlocked(): boolean {
    return this.blocked;
  }

  destroy(): void {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    if (this.mq) {
      if (typeof this.mq.removeEventListener === 'function') this.mq.removeEventListener('change', this.onMqChange);
      else if (typeof this.mq.removeListener === 'function') this.mq.removeListener(this.onMqChange);
    }
    if (this.blocked) {
      this.blocked = false;
      try {
        this.env.hooks.onOrientationBlocked?.(false);
      } catch {
        /* ignore */
      }
    }
    this.root.remove();
  }
}

/* ------------------------------------------------------------------ */
/* Shared manual content                                               */
/* ------------------------------------------------------------------ */

export function manualHtml(): string {
  return `
    <div class="ui-manual">
      <section class="ui-manual-sec">
        <h3 class="ui-manual-title"><span class="ui-manual-no">01</span>键盘操作 <em>KEYBOARD</em></h3>
        <ul class="ui-manual-list">
          <li><span class="ui-keygroup"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><span class="ui-key-or">/</span><kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd></span><span class="ui-manual-desc">移动</span></li>
          <li><span class="ui-keygroup"><kbd>J</kbd></span><span class="ui-manual-desc">攻击（可按住连击，自动瞄准最近目标）</span></li>
          <li><span class="ui-keygroup"><kbd>Space</kbd></span><span class="ui-manual-desc">闪避（短距离冲刺，可穿过危险区）</span></li>
          <li><span class="ui-keygroup"><kbd>E</kbd></span><span class="ui-manual-desc">交互（拾取档案、合闸、安抚、营救……）</span></li>
          <li><span class="ui-keygroup"><kbd>K</kbd></span><span class="ui-manual-desc">释放角色主动技能</span></li>
          <li><span class="ui-keygroup"><kbd>Esc</kbd></span><span class="ui-manual-desc">暂停 / 继续</span></li>
        </ul>
      </section>
      <section class="ui-manual-sec">
        <h3 class="ui-manual-title"><span class="ui-manual-no">02</span>触控操作 <em>TOUCH</em></h3>
        <ul class="ui-manual-list">
          <li><span class="ui-manual-tag">左摇杆</span><span class="ui-manual-desc">拖动移动；松手即停，支持与右侧按钮同时操作</span></li>
          <li><span class="ui-manual-tag">攻击</span><span class="ui-manual-desc">点击或按住；自动朝面向或最近目标出手</span></li>
          <li><span class="ui-manual-tag">闪避 / 技能</span><span class="ui-manual-desc">闪避按钮冲刺；技能按钮释放主动技能（带冷却环）</span></li>
          <li><span class="ui-manual-tag">交互</span><span class="ui-manual-desc">靠近可交互物时浮现「交互」键与提示</span></li>
          <li><span class="ui-manual-tag">暂停</span><span class="ui-manual-desc">右上角暂停键，可查看档案、音量与操作说明</span></li>
          <li><span class="ui-manual-tag">横屏</span><span class="ui-manual-desc">请横屏游玩；竖屏时游戏会提示旋转设备</span></li>
        </ul>
      </section>
      <section class="ui-manual-sec">
        <h3 class="ui-manual-title"><span class="ui-manual-no">03</span>潜行与追踪 <em>STEALTH</em></h3>
        <ul class="ui-manual-list">
          <li><span class="ui-manual-tag">隐蔽</span><span class="ui-manual-desc">进入草丛与掩体自动隐蔽，顶部显示「隐蔽中」；移动、攻击、闪避、踩到碎石或玻璃都会制造噪音。</span></li>
          <li><span class="ui-manual-tag">危险</span><span class="ui-manual-desc">被恐龙盯上时屏幕边缘泛红、顶部出现警示；被追猎时优先找掩体或冲刺脱离。</span></li>
          <li><span class="ui-manual-tag">方向</span><span class="ui-manual-desc">顶部方向箭头指向当前目标；目标在画面外时箭头会高亮并标出距离。</span></li>
          <li><span class="ui-manual-tag">恐龙</span><span class="ui-manual-desc">恐龙不会被杀死，只会被击退、麻醉或引开。霸王龙无法硬拼，只能躲藏、诱导或借电栅栏与诱饵逼退。</span></li>
        </ul>
      </section>
      <section class="ui-manual-sec">
        <h3 class="ui-manual-title"><span class="ui-manual-no">04</span>生还守则 <em>SURVIVAL</em></h3>
        <ul class="ui-manual-list">
          <li><span class="ui-manual-tag">检查点</span><span class="ui-manual-desc">生命归零会从最近检查点重来，已收集的档案与已完成的专属节点不会回退。</span></li>
          <li><span class="ui-manual-tag">专属节点</span><span class="ui-manual-desc">每位角色有 3 个专属节点（每章 1 个）。完成 3 / 3 进入「黎明」结局，否则进入「幸存者」结局。</span></li>
          <li><span class="ui-manual-tag">园区档案</span><span class="ui-manual-desc">全岛共 9 份档案（每章 3 份），可在暂停菜单阅读；收集与否不影响结局。</span></li>
          <li><span class="ui-manual-tag">四线并行</span><span class="ui-manual-desc">你只能选择一名角色深入园区；其余三人会在无线电与结局中被提及，并各自完成自己的事。</span></li>
        </ul>
      </section>
    </div>
  `;
}

export type InfoModalKind = 'credits' | 'help';

export class InfoModal {
  readonly root: HTMLDivElement;
  private panel: HTMLElement;
  private titleEl: HTMLElement;
  private kickerEl: HTMLElement;
  private scrollEl: HTMLElement;
  private closeBtn: HTMLButtonElement;
  private footCloseBtn: HTMLButtonElement;
  private openKind: InfoModalKind | null = null;
  private lastFocus: HTMLElement | null = null;
  private readonly env: UiEnv;
  private readonly onChange: ((open: boolean) => void) | undefined;

  constructor(stage: HTMLElement, env: UiEnv, onChange?: (open: boolean) => void) {
    this.env = env;
    this.onChange = onChange;
    this.root = document.createElement('div');
    this.root.className = 'ui-info ui-layer';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="ui-info-scrim" data-info-close></div>
      <div class="ui-info-panel" role="dialog" aria-modal="true" aria-labelledby="ui-info-title">
        <header class="ui-info-head">
          <div class="ui-info-heading">
            <div class="ui-kicker" data-info-kicker>COLOPHON</div>
            <h2 class="ui-info-title" id="ui-info-title" data-info-title>制作信息</h2>
          </div>
          <button type="button" class="ui-icon-btn ui-info-close" data-info-close aria-label="关闭">${icon('close', 20)}</button>
        </header>
        <div class="ui-info-scroll" data-info-scroll></div>
        <footer class="ui-info-foot">
          <div class="ui-info-foot-note">ESC 关闭 · NUBLAR ISLAND FIELD ARCHIVE</div>
          <button type="button" class="ui-btn ui-btn-secondary ui-info-foot-close" data-info-close>关闭</button>
        </footer>
      </div>
    `;
    this.panel = qs(this.root, '.ui-info-panel');
    this.titleEl = qs(this.root, '[data-info-title]');
    this.kickerEl = qs(this.root, '[data-info-kicker]');
    this.scrollEl = qs(this.root, '[data-info-scroll]');
    this.closeBtn = qs<HTMLButtonElement>(this.root, '.ui-info-close');
    this.footCloseBtn = qs<HTMLButtonElement>(this.root, '.ui-info-foot-close');
    this.root.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-info-close]')) {
        this.close();
      }
    });
    stage.appendChild(this.root);
  }

  isOpen(): boolean {
    return this.openKind !== null;
  }

  kind(): InfoModalKind | null {
    return this.openKind;
  }

  open(kind: InfoModalKind, trigger?: HTMLElement | null): void {
    this.lastFocus = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    this.openKind = kind;
    if (kind === 'credits') {
      this.kickerEl.textContent = 'COLOPHON';
      this.titleEl.textContent = '制作信息';
      this.panel.dataset.testid = 'credits-modal';
      this.closeBtn.dataset.testid = 'credits-close';
      this.footCloseBtn.dataset.testid = 'credits-close-foot';
      this.scrollEl.innerHTML = creditsHtml();
    } else {
      this.kickerEl.textContent = 'FIELD MANUAL';
      this.titleEl.textContent = '操作说明';
      this.panel.dataset.testid = 'help-modal';
      this.closeBtn.dataset.testid = 'help-close';
      this.footCloseBtn.dataset.testid = 'help-close-foot';
      this.scrollEl.innerHTML = `
        <div class="ui-info-lead">
          <p>风雨夜里没有教程关——但这份手册能让你活着走到码头。桌面键盘与横屏触控双端同权，全程无需鼠标。</p>
        </div>
        ${manualHtml()}
      `;
    }
    this.scrollEl.scrollTop = 0;
    this.root.hidden = false;
    this.root.classList.remove('is-leaving');
    this.env.sound('click');
    this.onChange?.(true);
    window.requestAnimationFrame(() => {
      try {
        this.closeBtn.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    });
  }

  close(silent = false): void {
    if (!this.openKind) return;
    this.openKind = null;
    this.root.hidden = true;
    if (!silent) this.env.sound('back');
    const focus = this.lastFocus;
    this.lastFocus = null;
    if (focus && focus.isConnected && focus.offsetParent !== null) {
      try {
        focus.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    }
    this.onChange?.(false);
  }

  /** Returns true when the key was consumed. */
  handleKey(event: KeyboardEvent): boolean {
    if (!this.openKind) return false;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!event.repeat) this.close();
      return true;
    }
    return false;
  }

  destroy(): void {
    this.root.remove();
  }
}

function creditsHtml(): string {
  const credits = CREDITS.map(
    (c) => `<div class="ui-credit-row"><dt>${esc(c.role)}</dt><dd>${esc(c.text)}</dd></div>`,
  ).join('');
  return `
    <section class="ui-credit-hero">
      <div class="ui-credit-emblem" aria-hidden="true">${SCREEN_ART.emblemSvg}</div>
      <div class="ui-credit-hero-text">
        <div class="ui-kicker">A NON-COMMERCIAL FAN TRIBUTE</div>
        <h2 class="ui-credit-title">${esc(TITLE_COPY.title)}</h2>
        <div class="ui-credit-en">${esc(TITLE_COPY.enTitle)}</div>
        <p class="ui-credit-tagline">${esc(TITLE_COPY.tagline)}</p>
      </div>
    </section>
    <section class="ui-credit-block">
      <h3 class="ui-credit-heading"><span>制作名单</span><em>CREDITS</em></h3>
      <dl class="ui-credit-list">${credits}</dl>
      <p class="ui-credit-note">全部插画、场景、音乐、音效与文本均由 Agent Team 原创，并以代码程序化生成；配音为 AI 合成语音（Microsoft Edge 神经网络语音，构建期生成、本地打包），不是真人演员录音，也不模仿电影演员。游戏运行时无外部请求与网络依赖（仅同源本地资源）。</p>
    </section>
    <section class="ui-credit-block ui-credit-disclaimer">
      <h3 class="ui-credit-heading"><span>同人声明</span><em>FAN DISCLAIMER</em></h3>
      <p>${esc(FAN_DISCLAIMER)}</p>
      <p class="ui-credit-note">本作无任何商业用途，亦不代表任何权利人立场。请勿将本作内容用于商业传播。</p>
    </section>
    <section class="ui-credit-block">
      <h3 class="ui-credit-heading"><span>操作说明</span><em>FIELD MANUAL</em></h3>
      ${manualHtml()}
    </section>
    <div class="ui-credit-foot">VERSION 1.1 · 1993.06.11 / NUBLAR ISLAND · 风暴夜 · 黎明前最后一班船</div>
  `;
}
