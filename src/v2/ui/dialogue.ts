/**
 * v2.0 Dialogue player: typewriter, absolute auto-advance (`autoAdvanceAtMs`),
 * click/Space cut/advance, skip, choices, portraits, radio & cutscene variants.
 */
import type { DialogueChoice, DialogueData, DialogueLine, DialogueResult } from './contract';
import { esc, iconHtml, pad2, portraitHtml } from './dom';
import type { ScreenController, ScreenHost } from './host';

const CHAR_MS = 24;
const SPEAKER_PORTRAIT: Record<string, string> = {
  格兰特: 'grant', 萨特勒: 'sattler', 马尔科姆: 'malcolm', 穆尔多: 'muldoon',
  老周: 'zhou', 小满: 'xiaoman', 林岚: 'linlan', 阿海: 'ahai',
  艾伦·格兰特: 'grant', 艾莉·萨特勒: 'sattler', 伊恩·马尔科姆: 'malcolm', 罗伯特·穆尔多: 'muldoon',
  电台: '', 哈蒙德: '', 广播: '', 无线电: '',
};

export class DialogueScreen implements ScreenController {
  readonly el: HTMLElement;
  private readonly data: DialogueData;
  private lines: DialogueLine[];
  private index = 0;
  private typing = false;
  private fullText = '';
  private shownChars = 0;
  private raf = 0;
  private typeStart = 0;
  private autoTimer = 0;
  private autoMs = 0;
  private lineStart = 0;
  private choicesOpen = false;
  private finished = false;
  private resolveFn: ((r: DialogueResult) => void) | null = null;
  private chosenIndex = 0;

  constructor(private readonly host: ScreenHost, data: DialogueData) {
    this.data = data;
    this.lines = data.lines ?? [];
    this.el = document.createElement('div');
    this.el.className = `v2-screen v2-dialogue v2-dlg-${data.variant === 'cutscene' ? 'cutscene' : 'npc'}`;
    this.el.dataset.testid = 'dialogue-box';
    this.el.dataset.variant = data.variant;
    this.el.dataset.auto = '0';
    this.el.tabIndex = -1;
    this.el.hidden = true;
    this.el.innerHTML = this.markup();
    this.bind();
  }

  private img(): ScreenHost['images'] {
    return this.host.images;
  }

  private markup(): string {
    const img = this.img();
    const variant = this.data.variant;
    const firstSpeaker = this.lines[0]?.speaker ?? '';
    return `
      <div class="v2-dlg-scrim" aria-hidden="true"></div>
      <div class="v2-dlg-bars" aria-hidden="true"><i></i><i></i></div>
      <div class="v2-dlg-top">
        <div class="v2-dlg-tag"><span class="v2-kline"></span>${variant === 'cutscene' ? '过场 · CUTSCENE' : '对话 · TRANSMISSION'}</div>
        <div class="v2-dlg-progress" data-ref="progress" data-testid="dialogue-progress">01 / 01</div>
      </div>
      <div class="v2-dlg-stage">
        <div class="v2-dlg-portrait-wrap" data-ref="portraitWrap" hidden>
          <div class="v2-dlg-portrait" data-ref="portrait"></div>
          <div class="v2-dlg-portrait-frame" aria-hidden="true"></div>
        </div>
        <div class="v2-dlg-card" data-ref="card">
          <div class="v2-dlg-radio-tag" data-ref="radioTag" hidden>${iconHtml(img, 'ui:radio', 13)}<span>园区无线电</span><em>RADIO</em></div>
          <div class="v2-dlg-speaker-row">
            <h3 class="v2-dlg-speaker" data-ref="speaker" data-testid="dialogue-speaker">${esc(firstSpeaker)}</h3>
            <span class="v2-dlg-role" data-ref="role"></span>
          </div>
          <p class="v2-dlg-text" data-ref="text" data-testid="dialogue-text"></p>
          <div class="v2-dlg-foot">
            <span class="v2-dlg-hint" data-ref="hint" data-testid="dialogue-hint"></span>
            <span class="v2-dlg-foot-right">
              <span class="v2-dlg-keys"><span class="v2-key">空格</span> / 点击</span>
              <button type="button" class="v2-btn v2-btn-text v2-dlg-skip" data-ref="skip" data-testid="dialogue-skip" aria-label="跳过对话">
                ${iconHtml(img, 'ui:exit', 14)}<span>跳过</span><em>ESC</em>
              </button>
            </span>
          </div>
        </div>
      </div>
      <div class="v2-dlg-choices" data-ref="choices" data-testid="dialogue-choices" hidden>
        <div class="v2-dlg-choice-panel" role="dialog" aria-modal="true" aria-label="抉择">
          <div class="v2-eyebrow">CHOICE · 抉择</div>
          <h3 class="v2-dlg-choice-prompt" data-ref="choicePrompt"></h3>
          <div class="v2-dlg-choice-list" data-ref="choiceList"></div>
          <div class="v2-dlg-choice-hint"><span class="v2-key">1</span>–<span class="v2-key">9</span> 选择 · <span class="v2-key">↑</span><span class="v2-key">↓</span> 移动 · <span class="v2-key">Enter</span> 确认</div>
        </div>
      </div>`;
  }

  private ref<T extends HTMLElement = HTMLElement>(name: string): T {
    return this.el.querySelector<T>(`[data-ref="${name}"]`) as T;
  }

  private bind(): void {
    this.el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      if (t.closest('[data-testid="dialogue-skip"]')) {
        e.stopPropagation();
        this.skip();
        return;
      }
      const opt = t.closest<HTMLElement>('[data-choice]');
      if (opt) {
        e.stopPropagation();
        this.choose(opt.dataset.choice ?? '');
        return;
      }
      if (this.choicesOpen) return;
      if (t.closest('.v2-dlg-choices')) return;
      this.onAdvance();
    });
  }

  /** Begin showing; returns the promise resolved with the player's result. */
  start(): Promise<DialogueResult> {
    return new Promise<DialogueResult>((resolve) => {
      this.resolveFn = resolve;
      this.el.hidden = false;
      if (!this.lines.length) {
        this.finish({ skipped: false, choiceId: null });
        return;
      }
      this.lineStart = performance.now();
      this.startLine(0);
      try {
        this.el.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    });
  }

  private get allowSkip(): boolean {
    return this.data.allowSkip !== false && !this.data.choices;
  }

  private startLine(i: number): void {
    this.index = i;
    this.choicesOpen = false;
    this.clearTimers();
    const line = this.lines[i];
    if (!line) {
      this.finish({ skipped: false, choiceId: null });
      return;
    }
    this.lineStart = performance.now();
    this.fullText = line.text ?? '';
    this.shownChars = 0;
    this.typing = true;
    this.el.dataset.auto = (this.data.autoAdvanceAtMs?.[i] ?? 0) > 0 ? '1' : '0';
    this.el.dataset.choices = '0';
    this.el.classList.remove('is-complete', 'is-radio', 'is-last');
    const textEl = this.ref('text');
    textEl.textContent = '';
    const speakerEl = this.ref('speaker');
    speakerEl.textContent = line.speaker || '—';
    const progress = this.ref('progress');
    progress.textContent = `${pad2(i + 1)} / ${pad2(this.lines.length)}`;
    const radio = !!line.radio || /电台|广播|无线电/.test(line.speaker ?? '');
    this.el.classList.toggle('is-radio', radio);
    const radioTag = this.ref('radioTag');
    radioTag.hidden = !radio;
    const roleEl = this.ref('role');
    roleEl.textContent = radio ? '' : (this.data.variant === 'cutscene' ? 'CUTSCENE' : '');
    // portrait
    const pWrap = this.ref('portraitWrap');
    const pEl = this.ref('portrait');
    let portrait = line.portraitUrl || '';
    if (!portrait) {
      const id = SPEAKER_PORTRAIT[line.speaker ?? ''];
      if (id) portrait = this.host.images[`portrait:${id}`] ?? '';
    }
    if (portrait) {
      pWrap.hidden = false;
      pEl.innerHTML = portraitHtml(portrait, line.speaker, 'v2-dlg-portrait-img', line.speaker);
    } else if (radio) {
      pWrap.hidden = true;
      pEl.innerHTML = '';
    } else {
      pWrap.hidden = true;
      pEl.innerHTML = '';
    }
    // skip visibility
    const skipBtn = this.ref('skip');
    skipBtn.hidden = !this.allowSkip;
    // auto-advance target is absolute from the start of the line
    this.autoMs = this.data.autoAdvanceAtMs?.[i] ?? 0;
    if (this.autoMs > 0) {
      this.autoTimer = window.setTimeout(() => this.onAuto(), this.autoMs);
    }
    this.updateHint();
    // notify App to play this line's voice
    try {
      this.data.onLineShow?.(i);
    } catch (err) {
      console.warn('[v2 ui] onLineShow failed', err);
    }
    this.typeStart = performance.now();
    this.tick();
  }

  private setHint(text: string): void {
    this.ref('hint').textContent = text;
  }

  private updateHint(): void {
    const last = this.index >= this.lines.length - 1;
    if (this.autoMs > 0) {
      this.setHint(this.typing ? '自动播放中 · 点击 / 空格 可立即切句' : '自动播放中 · 点击 / 空格 可立即切句');
    } else if (this.typing) {
      this.setHint('点击 / 空格 补全文字');
    } else if (last) {
      this.setHint(this.data.choices ? '点击 / 空格 查看抉择' : '点击 / 空格 / Enter 结束对话');
    } else {
      this.setHint('点击 / 空格 / Enter 继续');
    }
  }

  private tick = (): void => {
    if (!this.typing || this.finished) return;
    const elapsed = performance.now() - this.typeStart;
    const count = Math.min(this.fullText.length, Math.max(1, Math.floor(elapsed / CHAR_MS)));
    if (count !== this.shownChars) {
      this.shownChars = count;
      this.ref('text').textContent = this.fullText.slice(0, count);
    }
    if (count >= this.fullText.length) {
      this.completeTyping();
      return;
    }
    this.raf = window.requestAnimationFrame(this.tick);
  };

  private completeTyping(): void {
    if (!this.typing) return;
    this.typing = false;
    if (this.raf) {
      window.cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    this.ref('text').textContent = this.fullText;
    this.el.classList.add('is-complete');
    this.updateHint();
  }

  private clearTimers(): void {
    if (this.autoTimer) {
      window.clearTimeout(this.autoTimer);
      this.autoTimer = 0;
    }
    if (this.raf) {
      window.cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  private onAuto(): void {
    this.autoTimer = 0;
    if (this.finished || this.choicesOpen) return;
    this.completeTyping();
    this.advance();
  }

  private onAdvance(): void {
    if (this.finished || this.choicesOpen) return;
    if (this.typing) {
      // First click/Space completes the current line; the auto timer (if any) stays absolute.
      this.completeTyping();
      return;
    }
    if (this.autoTimer) {
      window.clearTimeout(this.autoTimer);
      this.autoTimer = 0;
    }
    this.advance();
  }

  private advance(): void {
    if (this.index + 1 < this.lines.length) {
      this.startLine(this.index + 1);
      return;
    }
    if (this.data.choices?.options?.length) {
      this.showChoices(this.data.choices);
      return;
    }
    this.finish({ skipped: false, choiceId: null });
  }

  private showChoices(choice: DialogueChoice): void {
    this.choicesOpen = true;
    this.clearTimers();
    this.completeTyping();
    this.data.onLineShow = undefined;
    this.el.dataset.choices = '1';
    this.el.dataset.auto = '0';
    this.ref('skip').hidden = true;
    this.setHint('请做出选择');
    const prompt = choice.prompt ?? '你的选择是？';
    this.ref('choicePrompt').textContent = prompt;
    const list = this.ref('choiceList');
    list.innerHTML = choice.options
      .map((o, i) => `<button type="button" class="v2-choice-btn" data-choice="${esc(o.id)}" data-testid="dialogue-choice-${esc(o.id)}" data-idx="${i}">
        <span class="v2-choice-key">${i + 1}</span><span class="v2-choice-label">${esc(o.label)}</span><span class="v2-choice-arrow" aria-hidden="true">→</span>
      </button>`)
      .join('');
    this.chosenIndex = 0;
    this.highlightChoice();
    const box = this.ref('choices');
    box.hidden = false;
    try {
      list.querySelector<HTMLButtonElement>('.v2-choice-btn')?.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
  }

  private highlightChoice(): void {
    const btns = Array.from(this.ref('choiceList').querySelectorAll<HTMLButtonElement>('.v2-choice-btn'));
    btns.forEach((b, i) => b.classList.toggle('is-focus', i === this.chosenIndex));
  }

  private choose(id: string): void {
    if (!this.choicesOpen || this.finished) return;
    const valid = this.data.choices?.options?.some((o) => o.id === id);
    if (!valid) return;
    this.finish({ skipped: false, choiceId: id });
  }

  private skip(): void {
    if (this.finished || this.choicesOpen || !this.allowSkip) return;
    this.finish({ skipped: true, choiceId: null });
  }

  private finish(result: DialogueResult): void {
    if (this.finished) return;
    this.finished = true;
    this.clearTimers();
    this.typing = false;
    this.choicesOpen = false;
    this.el.hidden = true;
    const fn = this.resolveFn;
    this.resolveFn = null;
    fn?.(result);
  }

  /** Force-resolve when another screen replaces the dialogue. */
  cancel(): void {
    this.finish({ skipped: true, choiceId: null });
  }

  dispose(): void {
    this.finish({ skipped: true, choiceId: null });
    this.clearTimers();
  }

  handleKey(e: KeyboardEvent): boolean {
    const target = e.target as HTMLElement | null;
    const onButton = !!target?.closest?.('button, input, select, textarea');
    if (this.choicesOpen) {
      const opts = this.data.choices?.options ?? [];
      if (/^[1-9]$/.test(e.key)) {
        const opt = opts[Number(e.key) - 1];
        if (opt) {
          e.preventDefault();
          this.choose(opt.id);
        }
        return true;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (opts.length) {
          this.chosenIndex = (this.chosenIndex + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length;
          this.highlightChoice();
          try {
            this.ref('choiceList').querySelectorAll<HTMLButtonElement>('.v2-choice-btn')[this.chosenIndex]?.focus({ preventScroll: true });
          } catch {
            /* ignore */
          }
        }
        return true;
      }
      if (e.key === 'Enter' && !onButton) {
        e.preventDefault();
        const opt = opts[this.chosenIndex] ?? opts[0];
        if (opt) this.choose(opt.id);
        return true;
      }
      if (e.key === ' ' && !onButton) {
        e.preventDefault();
        return true;
      }
      return e.key === 'Escape';
    }
    if (e.key === ' ' || e.key === 'Enter') {
      if (onButton) return false; // let native button activation (skip) work
      e.preventDefault();
      this.onAdvance();
      return true;
    }
    if (e.key === 'Escape') {
      this.skip();
      return true;
    }
    return false;
  }
}

export function createDialogueScreen(host: ScreenHost, data: DialogueData): { screen: DialogueScreen; promise: Promise<DialogueResult> } {
  const screen = new DialogueScreen(host, data);
  return { screen, promise: screen.start() };
}
