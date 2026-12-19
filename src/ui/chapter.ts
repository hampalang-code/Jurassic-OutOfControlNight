/**
 * Full-screen chapter / prologue title card. Resolves when the player clicks,
 * presses Space/Enter or hits the continue button.
 */
import { CHAPTER_COPY, PROLOGUE_COPY } from '../content';
import { SCREEN_ART } from '../art/screens';
import type { ChapterCardData } from './contract';
import type { UiEnv } from './env';
import { chapterCn, esc, icon, qs, setHidden, setText } from './dom';

export class ChapterCard {
  readonly root: HTMLElement;
  private readonly env: UiEnv;

  private artEl: HTMLElement;
  private kickerEl: HTMLElement;
  private kindEl: HTMLElement;
  private titleEl: HTMLElement;
  private enEl: HTMLElement;
  private taglineEl: HTMLElement;
  private locEl: HTMLElement;
  private bodyEl: HTMLElement;
  private continueLabelEl: HTMLElement;
  private numEl: HTMLElement;

  private active = false;
  private resolved = false;
  private pendingResolve: (() => void) | null = null;
  private hideTimer = 0;
  private gen = 0;

  constructor(stage: HTMLElement, env: UiEnv) {
    this.env = env;
    this.root = document.createElement('section');
    this.root.className = 'ui-chapter ui-layer';
    this.root.dataset.testid = 'chapter-screen';
    this.root.hidden = true;
    this.root.tabIndex = -1;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '章节卡');
    this.root.innerHTML = `
      <div class="ui-chapter-art" aria-hidden="true"></div>
      <div class="ui-chapter-scrim" aria-hidden="true"></div>
      <div class="ui-chapter-rain" aria-hidden="true"></div>
      <div class="ui-chapter-grain" aria-hidden="true"></div>
      <div class="ui-chapter-frame" aria-hidden="true"></div>
      <div class="ui-chapter-num" aria-hidden="true" data-chapter-num>01</div>
      <div class="ui-chapter-content">
        <div class="ui-chapter-kicker">
          <span class="ui-chapter-rule" aria-hidden="true"></span>
          <span data-chapter-kicker>CHAPTER 01</span>
          <span class="ui-chapter-dot" aria-hidden="true"></span>
          <span data-chapter-kind>第一章</span>
        </div>
        <h1 class="ui-chapter-title" data-chapter-title></h1>
        <div class="ui-chapter-en" data-chapter-en></div>
        <p class="ui-chapter-tagline" data-chapter-tagline></p>
        <div class="ui-chapter-loc" data-chapter-loc></div>
        <div class="ui-chapter-body" data-chapter-body></div>
        <div class="ui-chapter-actions">
          <button type="button" class="ui-btn ui-btn-primary ui-btn-lg ui-chapter-btn" data-testid="chapter-continue">
            <span class="ui-btn-ico" aria-hidden="true">${icon('play', 17)}</span>
            <span class="ui-btn-label"><b data-continue-label>继续</b><em>CONTINUE</em></span>
            <span class="ui-chapter-btn-arrow" aria-hidden="true">${icon('arrowRight', 17)}</span>
          </button>
          <span class="ui-chapter-hint">点击任意处 · <kbd>Space</kbd> / <kbd>Enter</kbd> 继续</span>
        </div>
      </div>
      <div class="ui-chapter-foot">
        <span>NUBLAR ISLAND</span><i aria-hidden="true"></i><span>NIGHTFALL</span><i aria-hidden="true"></i><span>06 / 11 / 1993</span>
      </div>
    `;

    this.artEl = qs(this.root, '.ui-chapter-art');
    this.kickerEl = qs(this.root, '[data-chapter-kicker]');
    this.kindEl = qs(this.root, '[data-chapter-kind]');
    this.titleEl = qs(this.root, '[data-chapter-title]');
    this.enEl = qs(this.root, '[data-chapter-en]');
    this.taglineEl = qs(this.root, '[data-chapter-tagline]');
    this.locEl = qs(this.root, '[data-chapter-loc]');
    this.bodyEl = qs(this.root, '[data-chapter-body]');
    this.continueLabelEl = qs(this.root, '[data-continue-label]');
    this.numEl = qs(this.root, '[data-chapter-num]');

    this.root.addEventListener('click', () => this.activate());
    stage.appendChild(this.root);
  }

  isOpen(): boolean {
    // Once the player confirms, the card is only fading out (pointer-events:
    // none) — stop treating it as an overlay so the HUD / touch controls are
    // restored immediately underneath the fade.
    return this.active && !this.resolved;
  }

  show(data: ChapterCardData): Promise<void> {
    // Resolve any previous unhidden card so no awaiting caller can hang.
    if (this.pendingResolve) {
      const prev = this.pendingResolve;
      this.pendingResolve = null;
      prev();
    }
    window.clearTimeout(this.hideTimer);
    this.gen += 1;
    this.active = true;
    this.resolved = false;
    this.root.classList.remove('is-leaving');

    const isPrologue = data.kind === 'prologue';
    const chapter = data.chapter ?? 1;
    const meta = CHAPTER_COPY[chapter];
    const artMap = SCREEN_ART.chapterArt;
    let artUrl = data.artUrl;
    if (!artUrl) {
      artUrl = isPrologue ? artMap.prologue : artMap[String(chapter) as '1' | '2' | '3'] ?? artMap['1'];
    }

    const title = data.title || (isPrologue ? PROLOGUE_COPY.title : meta?.title ?? '') || '未命名章节';
    const enTitle = data.enTitle ?? (isPrologue ? PROLOGUE_COPY.enTitle : meta?.enTitle ?? '');
    const tagline = data.tagline ?? (isPrologue ? '' : meta?.tagline ?? '');
    const location =
      data.location ?? (isPrologue ? '努布拉岛 · 风暴将至' : meta?.location ?? '');
    const body = data.body && data.body.length ? data.body : isPrologue ? PROLOGUE_COPY.body : [];

    this.artEl.style.backgroundImage = `url("${artUrl}")`;
    setText(this.kickerEl, isPrologue ? 'PROLOGUE' : `CHAPTER ${String(chapter).padStart(2, '0')}`);
    setText(this.kindEl, isPrologue ? '序章' : chapterCn(chapter));
    setText(this.numEl, isPrologue ? '00' : String(chapter).padStart(2, '0'));
    setText(this.titleEl, title);
    setText(this.enEl, enTitle);
    setText(this.taglineEl, tagline);
    setHidden(this.taglineEl, !tagline);
    if (location) {
      this.locEl.innerHTML = `${icon('compass', 13)}<span>${esc(location)}</span>`;
      setHidden(this.locEl, false);
    } else {
      setHidden(this.locEl, true);
    }
    this.bodyEl.innerHTML = body.map((p) => `<p>${esc(p)}</p>`).join('');
    setHidden(this.bodyEl, body.length === 0);
    setText(this.continueLabelEl, data.continueLabel && data.continueLabel.trim() ? data.continueLabel.trim() : '继续');

    this.root.hidden = false;
    // Restart the entrance animation even if the card was recently visible.
    // (display:none → display:flex already restarts CSS animations; this also
    // handles rapid re-showing without a paint in between.)
    void this.root.offsetWidth;
    try {
      this.root.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }

    return new Promise<void>((resolve) => {
      this.pendingResolve = resolve;
    });
  }

  /** Resolve + dismiss without waiting for a click (screen replaced / hideAll). */
  forceResolve(): void {
    window.clearTimeout(this.hideTimer);
    const resolve = this.pendingResolve;
    this.pendingResolve = null;
    this.active = false;
    this.resolved = true;
    this.root.hidden = true;
    this.root.classList.remove('is-leaving');
    if (resolve) resolve();
  }

  private activate(): void {
    if (!this.active || this.resolved) return;
    this.resolved = true;
    this.env.sound('confirm');
    const resolve = this.pendingResolve;
    this.pendingResolve = null;
    this.root.classList.add('is-leaving');
    if (resolve) resolve();
    const gen = this.gen;
    this.hideTimer = window.setTimeout(() => {
      if (gen !== this.gen) return;
      this.root.hidden = true;
      this.root.classList.remove('is-leaving');
      this.active = false;
    }, 300);
  }

  /** Returns true when the key was consumed. */
  handleKey(event: KeyboardEvent): boolean {
    if (!this.active) return false;
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) this.activate();
      return true;
    }
    if (event.key === 'Escape') {
      // Never let Esc fall through to the pause handler while a card is up.
      event.preventDefault();
      return true;
    }
    return false;
  }

  destroy(): void {
    this.forceResolve();
    this.root.remove();
  }
}
