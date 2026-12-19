/**
 * Radio / cutscene dialogue overlay with a typewriter reveal. Clicking anywhere,
 * Space or Enter first completes the line, then advances; the last line resolves
 * the promise. `allowSkip` adds a skip button, `autoAdvanceMs` auto-advances.
 */
import type { RadioLine } from '../game/types';
import type { DialogueData } from './contract';
import type { UiEnv } from './env';
import { esc, icon, prefersReducedMotion, qs, setHidden, setText } from './dom';

const CHAR_MS = 26;

export class DialogueOverlay {
  readonly root: HTMLElement;
  private readonly env: UiEnv;

  private modeEl: HTMLElement;
  private modeEnEl: HTMLElement;
  private progressEl: HTMLElement;
  private speakerEl: HTMLElement;
  private textEl: HTMLElement;
  private hintEl: HTMLElement;
  private skipBtn: HTMLButtonElement;
  private nextBtn: HTMLButtonElement;
  private nextLabel: HTMLElement;

  private active = false;
  private lines: RadioLine[] = [];
  private index = 0;
  private variant: 'radio' | 'cutscene' = 'radio';
  private allowSkip = false;
  private autoAdvanceMs = 0;
  /** Per-line auto-advance delays (ms) when the engine follows voice clips; null = use autoAdvanceMs. */
  private lineDelays: number[] | null = null;
  private onLineShow: ((index: number, line: RadioLine) => void) | null = null;
  private typing = false;
  private fullText = '';
  private startTs = 0;
  private raf = 0;
  private autoTimer = 0;
  private hideTimer = 0;
  private pendingResolve: (() => void) | null = null;
  private gen = 0;

  constructor(stage: HTMLElement, env: UiEnv) {
    this.env = env;
    this.root = document.createElement('section');
    this.root.className = 'ui-dialogue ui-layer';
    this.root.dataset.testid = 'dialogue-box';
    this.root.hidden = true;
    this.root.tabIndex = -1;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', '对话');
    this.root.innerHTML = `
      <div class="ui-dialogue-scrim" aria-hidden="true"></div>
      <div class="ui-dialogue-letterbox is-top" aria-hidden="true"></div>
      <div class="ui-dialogue-letterbox is-bottom" aria-hidden="true"></div>
      <div class="ui-dialogue-scan" aria-hidden="true"></div>
      <div class="ui-dialogue-wrap">
        <div class="ui-dialogue-panel">
          <div class="ui-dialogue-head">
            <div class="ui-dialogue-mode">
              <span class="ui-dialogue-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
              <span data-dialogue-mode>无线电通讯</span>
              <em data-dialogue-mode-en>RADIO</em>
            </div>
            <div class="ui-dialogue-progress" data-dialogue-progress>01 / 01</div>
          </div>
          <div class="ui-dialogue-speaker-row">
            <span class="ui-dialogue-speaker" data-dialogue-speaker></span>
            <span class="ui-dialogue-speaker-rule" aria-hidden="true"></span>
          </div>
          <p class="ui-dialogue-text" data-dialogue-text aria-live="polite"></p>
          <div class="ui-dialogue-foot">
            <span class="ui-dialogue-hint" data-dialogue-hint>点击任意处 / <kbd>Space</kbd> / <kbd>Enter</kbd> 继续</span>
            <div class="ui-dialogue-actions">
              <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm ui-dialogue-skip" data-testid="dialogue-skip" hidden>
                ${icon('chevron', 14)}<span>跳过</span>
              </button>
              <button type="button" class="ui-btn ui-btn-secondary ui-btn-sm ui-dialogue-next" data-testid="dialogue-next">
                <span data-dialogue-next-label>继续</span>${icon('arrowRight', 14)}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.modeEl = qs(this.root, '[data-dialogue-mode]');
    this.modeEnEl = qs(this.root, '[data-dialogue-mode-en]');
    this.progressEl = qs(this.root, '[data-dialogue-progress]');
    this.speakerEl = qs(this.root, '[data-dialogue-speaker]');
    this.textEl = qs(this.root, '[data-dialogue-text]');
    this.hintEl = qs(this.root, '[data-dialogue-hint]');
    this.skipBtn = qs<HTMLButtonElement>(this.root, '[data-testid="dialogue-skip"]');
    this.nextBtn = qs<HTMLButtonElement>(this.root, '[data-testid="dialogue-next"]');
    this.nextLabel = qs(this.root, '[data-dialogue-next-label]');

    this.root.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-testid="dialogue-skip"]')) {
        this.skip();
        return;
      }
      this.advance();
    });

    stage.appendChild(this.root);
  }

  isOpen(): boolean {
    return this.active;
  }

  show(data: DialogueData): Promise<void> {
    // Resolve any previous dialogue to avoid hanging an awaiting caller.
    if (this.pendingResolve) {
      const prev = this.pendingResolve;
      this.pendingResolve = null;
      prev();
    }
    this.clearTimers();
    window.clearTimeout(this.hideTimer);
    this.gen += 1;
    this.root.classList.remove('is-leaving');

    const lines = (data.lines ?? []).filter((l) => l && typeof l.text === 'string');
    if (lines.length === 0) {
      this.active = false;
      this.root.hidden = true;
      return Promise.resolve();
    }

    this.active = true;
    this.lines = lines;
    this.index = 0;
    this.variant = data.variant === 'cutscene' ? 'cutscene' : 'radio';
    this.allowSkip = !!data.allowSkip;
    const fallbackAuto = Number(data.autoAdvanceMs);
    this.autoAdvanceMs = Number.isFinite(fallbackAuto) && fallbackAuto > 0 ? fallbackAuto : 0;
    this.lineDelays = Array.isArray(data.lineAutoAdvanceMs) ? data.lineAutoAdvanceMs : null;
    this.onLineShow = typeof data.onLineShow === 'function' ? data.onLineShow : null;

    this.root.classList.toggle('is-cutscene', this.variant === 'cutscene');
    this.root.classList.toggle('is-radio', this.variant === 'radio');
    this.root.dataset.variant = this.variant;
    if (this.variant === 'cutscene') {
      setText(this.modeEl, '现场通讯');
      setText(this.modeEnEl, 'CUTSCENE');
    } else {
      setText(this.modeEl, '无线电通讯');
      setText(this.modeEnEl, 'RADIO');
    }
    setHidden(this.skipBtn, !this.allowSkip);
    this.skipBtn.disabled = !this.allowSkip;
    this.textEl.textContent = '';
    this.root.hidden = false;
    try {
      this.root.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }

    this.startLine();
    return new Promise<void>((resolve) => {
      this.pendingResolve = resolve;
    });
  }

  private startLine(): void {
    this.clearTimers();
    const line = this.lines[this.index];
    if (!line) {
      this.finish();
      return;
    }
    this.fullText = String(line.text ?? '');
    this.typing = true;
    this.startTs = 0;
    this.textEl.textContent = '';
    setText(this.speakerEl, String(line.speaker ?? ''));
    setText(this.progressEl, `${String(this.index + 1).padStart(2, '0')} / ${String(this.lines.length).padStart(2, '0')}`);
    const last = this.index >= this.lines.length - 1;
    setText(this.nextLabel, last ? '结束' : '继续');
    const auto = this.lineDelayFor(this.index) > 0;
    this.root.dataset.auto = auto ? '1' : '0';
    this.hintEl.innerHTML = auto
      ? '自动播放中 · 点击任意处可立即继续'
      : '点击任意处 / <kbd>Space</kbd> / <kbd>Enter</kbd> 继续';
    this.root.classList.toggle('is-last', last);
    this.root.classList.remove('is-complete');

    // Voice hook: fire for every line that becomes active (never on skip/forceResolve).
    if (this.active && this.onLineShow) {
      try {
        this.onLineShow(this.index, line);
      } catch (err) {
        console.warn('[ui] dialogue onLineShow failed', err);
      }
    }

    if (prefersReducedMotion() || this.fullText.length === 0) {
      this.completeLine();
      return;
    }
    this.typing = true;
    this.startTs = performance.now();
    this.raf = window.requestAnimationFrame(this.tick);
  }

  /** Delay (ms) after the current line is fully revealed; 0 = manual advance. */
  private lineDelayFor(index: number): number {
    if (this.lineDelays) {
      const raw = Number(this.lineDelays[index]);
      return Number.isFinite(raw) && raw > 0 ? raw : 0;
    }
    return this.autoAdvanceMs;
  }

  private tick = (ts: number): void => {
    if (!this.typing || !this.active) return;
    if (!this.startTs) this.startTs = ts;
    const elapsed = Math.max(0, ts - this.startTs);
    const count = Math.min(this.fullText.length, Math.floor(elapsed / CHAR_MS));
    if (count > 0) {
      this.textEl.textContent = this.fullText.slice(0, count);
    }
    if (count >= this.fullText.length) {
      this.completeLine();
      return;
    }
    this.raf = window.requestAnimationFrame(this.tick);
  };

  private completeLine(): void {
    if (this.raf) {
      window.cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    this.typing = false;
    this.textEl.textContent = this.fullText;
    this.root.classList.add('is-complete');
    const delay = this.lineDelayFor(this.index);
    if (delay > 0 && this.active) {
      this.autoTimer = window.setTimeout(() => {
        this.autoTimer = 0;
        if (this.active) this.advance();
      }, delay);
    }
  }

  private advance(): void {
    if (!this.active) return;
    if (this.autoTimer) {
      window.clearTimeout(this.autoTimer);
      this.autoTimer = 0;
    }
    if (this.typing) {
      this.completeLine();
      return;
    }
    this.index += 1;
    if (this.index >= this.lines.length) {
      this.finish();
      return;
    }
    this.startLine();
  }

  private skip(): void {
    if (!this.active || !this.allowSkip) return;
    this.finish();
  }

  private finish(): void {
    if (!this.active && !this.pendingResolve) return;
    this.clearTimers();
    this.active = false;
    this.typing = false;
    this.onLineShow = null;
    const resolve = this.pendingResolve;
    this.pendingResolve = null;
    if (resolve) resolve();
    if (this.root.hidden) return;
    this.root.classList.add('is-leaving');
    const gen = this.gen;
    this.hideTimer = window.setTimeout(() => {
      if (gen !== this.gen) return;
      this.root.hidden = true;
      this.root.classList.remove('is-leaving');
    }, 240);
  }

  /** Resolve + hide immediately (screen replaced / hideAll / destroy). */
  forceResolve(): void {
    this.clearTimers();
    window.clearTimeout(this.hideTimer);
    this.gen += 1;
    this.active = false;
    this.typing = false;
    this.onLineShow = null;
    this.root.hidden = true;
    this.root.classList.remove('is-leaving');
    const resolve = this.pendingResolve;
    this.pendingResolve = null;
    if (resolve) resolve();
  }

  private clearTimers(): void {
    if (this.raf) {
      window.cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    if (this.autoTimer) {
      window.clearTimeout(this.autoTimer);
      this.autoTimer = 0;
    }
  }

  /** Returns true when the key belonged to the dialogue (App prevents default). */
  handleKey(event: KeyboardEvent): boolean {
    if (!this.active) return false;
    const key = event.key;
    if (key === 'Escape') {
      event.preventDefault();
      return true;
    }
    if (key !== ' ' && key !== 'Enter') return false;
    event.preventDefault();
    if (event.repeat) return true;
    const target = event.target as HTMLElement | null;
    if (target?.closest('[data-testid="dialogue-skip"]')) {
      this.skip();
      return true;
    }
    this.advance();
    return true;
  }

  destroy(): void {
    this.forceResolve();
    this.root.remove();
  }
}

/** Re-exported for tests / debug previews. */
export function dialogueHasSkip(data: DialogueData): boolean {
  return !!data.allowSkip;
}

void esc;
