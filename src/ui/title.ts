/**
 * Title screen: storm-night key art, original wordmark, primary actions,
 * sound toggle and the colophon modal.
 */
import { CHARACTER_COPY, TITLE_COPY } from '../content';
import { SCREEN_ART } from '../art/screens';
import type { TitleData } from './contract';
import type { UiEnv } from './env';
import { esc, icon, qs, setHidden, setText } from './dom';
import type { InfoModal } from './overlays';

export class TitleScreen {
  readonly root: HTMLElement;
  private readonly env: UiEnv;
  private readonly info: InfoModal;

  private bgEl: HTMLElement;
  private logoEl: HTMLElement;
  private taglineEl: HTMLElement;
  private startBtn: HTMLButtonElement;
  private continueBtn: HTMLButtonElement;
  private creditsBtn: HTMLButtonElement;
  private soundBtn: HTMLButtonElement;
  private voiceBtn: HTMLButtonElement;
  private voiceEnabled = true;
  private saveEl: HTMLElement;
  private dossierLastEl: HTMLElement;
  private active = false;

  constructor(stage: HTMLElement, env: UiEnv, info: InfoModal) {
    this.env = env;
    this.info = info;
    this.root = document.createElement('section');
    this.root.className = 'ui-title ui-screen ui-layer';
    this.root.dataset.testid = 'title-screen';
    this.root.hidden = true;
    this.root.setAttribute('aria-label', '侏罗纪公园：失控之夜 · 标题');
    this.root.innerHTML = `
      <div class="ui-title-bg" aria-hidden="true"></div>
      <div class="ui-title-rain" aria-hidden="true"><i></i><i></i></div>
      <div class="ui-title-lightning" aria-hidden="true"></div>
      <div class="ui-title-glow" aria-hidden="true"></div>
      <div class="ui-title-vignette" aria-hidden="true"></div>
      <div class="ui-title-grain" aria-hidden="true"></div>

      <header class="ui-title-top">
        <div class="ui-title-kicker">
          <span class="ui-kicker-dot" aria-hidden="true"></span>
          <span>原创非商业同人 · 风暴夜 1993</span>
          <span class="ui-title-kicker-en">NUBLAR ISLAND</span>
        </div>
        <div class="ui-title-tools">
          <button type="button" class="ui-sound-btn ui-voice-btn" data-testid="title-voice-toggle" aria-label="切换配音" aria-pressed="true"></button>
          <button type="button" class="ui-sound-btn" data-testid="title-sound" aria-label="切换声音" aria-pressed="false"></button>
        </div>
      </header>

      <div class="ui-title-main">
        <div class="ui-title-hero">
          <div class="ui-title-logo" aria-label="${esc(TITLE_COPY.title)}"></div>
          <p class="ui-title-tagline"></p>
          <div class="ui-title-actions">
            <button type="button" class="ui-btn ui-btn-primary ui-btn-lg ui-title-start" data-testid="title-start">
              <span class="ui-btn-ico" aria-hidden="true">${icon('play', 18)}</span>
              <span class="ui-btn-label"><b>开始冒险</b><em>NEW GAME</em></span>
            </button>
            <button type="button" class="ui-btn ui-btn-secondary ui-btn-lg ui-title-continue" data-testid="title-continue" hidden>
              <span class="ui-btn-ico" aria-hidden="true">${icon('arrowRight', 18)}</span>
              <span class="ui-btn-label"><b>继续游戏</b><em>CONTINUE</em></span>
            </button>
            <button type="button" class="ui-btn ui-btn-ghost ui-title-credits" data-testid="title-credits">
              <span class="ui-btn-ico" aria-hidden="true">${icon('info', 16)}</span>
              <span class="ui-btn-label"><b>制作信息</b></span>
            </button>
          </div>
          <div class="ui-title-save" hidden></div>
          <div class="ui-title-hint">
            <span class="ui-hint-desktop"><kbd>Enter</kbd> 确认 · <kbd>Tab</kbd> 切换 · 全程无需鼠标</span>
            <span class="ui-hint-touch">横屏触控 · 点击开始你的逃亡</span>
          </div>
        </div>

        <aside class="ui-title-dossier" aria-hidden="true">
          <div class="ui-dossier-head"><span>INCIDENT LOG</span><span>NO. 07</span></div>
          <div class="ui-dossier-title">现场记录 <em>NUBLAR ISLAND</em></div>
          <dl class="ui-dossier-grid">
            <div><dt>地点</dt><dd>努布拉岛</dd></div>
            <div><dt>时间</dt><dd>1993.06.11 · 20:07</dd></div>
            <div><dt>状态</dt><dd class="is-alarm">围栏断电</dd></div>
            <div><dt>撤离</dt><dd>黎明前最后一班船</dd></div>
          </dl>
          <div class="ui-dossier-last" hidden></div>
          <div class="ui-dossier-stamp">CLASSIFIED</div>
        </aside>
      </div>

      <footer class="ui-title-foot">
        <span>一场关于风暴、围栏与黎明前最后一班船的非商业同人冒险</span>
        <span class="ui-title-foot-en">A NON-COMMERCIAL FAN TRIBUTE · 1993</span>
      </footer>
    `;

    this.bgEl = qs(this.root, '.ui-title-bg');
    this.logoEl = qs(this.root, '.ui-title-logo');
    this.taglineEl = qs(this.root, '.ui-title-tagline');
    this.startBtn = qs<HTMLButtonElement>(this.root, '[data-testid="title-start"]');
    this.continueBtn = qs<HTMLButtonElement>(this.root, '[data-testid="title-continue"]');
    this.creditsBtn = qs<HTMLButtonElement>(this.root, '[data-testid="title-credits"]');
    this.soundBtn = qs<HTMLButtonElement>(this.root, '[data-testid="title-sound"]');
    this.voiceBtn = qs<HTMLButtonElement>(this.root, '[data-testid="title-voice-toggle"]');
    this.saveEl = qs(this.root, '.ui-title-save');
    this.dossierLastEl = qs(this.root, '.ui-dossier-last');

    this.startBtn.addEventListener('click', () => {
      this.env.sound('confirm');
      this.env.hooks.onOpenSelect('new');
    });
    this.continueBtn.addEventListener('click', () => {
      this.env.sound('confirm');
      this.env.hooks.onOpenSelect('continue');
    });
    this.creditsBtn.addEventListener('click', () => {
      this.env.sound('click');
      this.info.open('credits', this.creditsBtn);
    });
    this.soundBtn.addEventListener('click', () => {
      const next = !this.env.getMuted();
      this.env.setMuted(next);
      this.env.hooks.onMuteChange(next);
      this.renderSound();
      this.env.sound('click');
    });
    this.voiceBtn.addEventListener('click', () => {
      const next = !this.voiceEnabled;
      this.voiceEnabled = next;
      this.renderVoice();
      this.env.hooks.onVoiceToggle?.(next);
      this.env.sound('click');
    });

    stage.appendChild(this.root);
  }

  isOpen(): boolean {
    return this.active;
  }

  show(data: TitleData): void {
    this.active = true;
    this.env.setMuted(!!data.muted);
    this.env.setVolume(typeof data.volume === 'number' ? data.volume : this.env.getVolume());
    this.voiceEnabled = data.voiceEnabled !== false;
    this.bgEl.style.backgroundImage = `url("${SCREEN_ART.titleBgUrl}")`;
    this.logoEl.innerHTML = SCREEN_ART.logoSvg;
    setText(this.taglineEl, TITLE_COPY.tagline);

    const hasContinue = !!data.hasContinue;
    setHidden(this.continueBtn, !hasContinue);
    const last = data.lastCharacter ? CHARACTER_COPY[data.lastCharacter] : null;
    if (hasContinue && last) {
      this.saveEl.innerHTML = `${icon('tape', 14)}<span>上次行动：<b>${esc(last.name)}</b></span><em>${esc(last.enName)}</em>`;
      setHidden(this.saveEl, false);
      this.dossierLastEl.innerHTML = `<span>上次行动</span><b>${esc(last.name)}</b><em>${esc(last.enName)}</em>`;
      setHidden(this.dossierLastEl, false);
    } else {
      setHidden(this.saveEl, true);
      setHidden(this.dossierLastEl, true);
    }
    this.renderSound();
    this.renderVoice();
    this.root.hidden = false;
    window.requestAnimationFrame(() => {
      try {
        this.startBtn.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    });
  }

  hide(): void {
    this.active = false;
    this.root.hidden = true;
  }

  private renderSound(): void {
    const muted = this.env.getMuted();
    this.soundBtn.classList.toggle('is-muted', muted);
    this.soundBtn.setAttribute('aria-pressed', String(muted));
    this.soundBtn.setAttribute('aria-label', muted ? '声音已关闭，点击开启' : '声音已开启，点击静音');
    this.soundBtn.innerHTML = `${icon(muted ? 'soundOff' : 'soundOn', 18)}<span>${muted ? '声音 关' : '声音 开'}</span>`;
  }

  private renderVoice(): void {
    const on = this.voiceEnabled;
    this.voiceBtn.classList.toggle('is-off', !on);
    this.voiceBtn.setAttribute('aria-pressed', String(on));
    this.voiceBtn.setAttribute('aria-label', on ? '配音已开启，点击关闭' : '配音已关闭，点击开启');
    this.voiceBtn.dataset.enabled = on ? 'true' : 'false';
    this.voiceBtn.innerHTML = `${icon(on ? 'mic' : 'micOff', 18)}<span>${on ? '配音 开' : '配音 关'}</span>`;
  }

  destroy(): void {
    this.root.remove();
  }
}
