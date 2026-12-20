/**
 * v2.0 cinematic front-end screens: Title, Select, Prologue, Chapter card.
 * Dark realistic tone: ink-green / charcoal / bone / amber / blood.
 */
import type {
  ChapterCardModel, CharacterId, Difficulty, HelpModel, PrologueModel, SelectCharacterModel,
  SelectModel, Settings, TitleModel,
} from './contract';
import {
  artLayer, CHARACTER_BY_ID, CHAPTER_EN, CHAPTER_LABEL, DIFF_INFO, DIFFICULTY_SHORT, esc,
  iconHtml, portraitHtml, quoteHtml,
} from './dom';
import type { ScreenController, ScreenHost } from './host';

/* ------------------------------ help / about ----------------------------- */

export function helpMarkup(help: HelpModel): string {
  const controls = help.controls
    .map((c) => `<div class="v2-kv"><span class="v2-kbd">${esc(c.keys)}</span><span>${esc(c.action)}</span></div>`)
    .join('');
  const touch = help.touchControls
    .map((c) => `<div class="v2-kv"><span class="v2-kbd v2-kbd-touch">${esc(c.action)}</span><span>${esc(c.hint)}</span></div>`)
    .join('');
  const tips = help.tips.map((t) => `<li>${esc(t)}</li>`).join('');
  const sections = help.sections
    .map((s) => `<section class="v2-help-sec"><h4>${esc(s.title)}</h4>${s.body.map((p) => `<p>${esc(p)}</p>`).join('')}</section>`)
    .join('');
  return `
    <div class="v2-help-grid">
      <div class="v2-help-col">
        <h4><span class="v2-h-ico">${iconHtml({}, 'ui:map', 14)}</span>键鼠操作</h4>
        <div class="v2-kv-list">${controls}</div>
        <h4><span class="v2-h-ico">${iconHtml({}, 'ui:objective', 14)}</span>触控操作</h4>
        <div class="v2-kv-list">${touch}</div>
      </div>
      <div class="v2-help-col">
        <h4><span class="v2-h-ico">${iconHtml({}, 'ui:danger', 14)}</span>生存要点</h4>
        <ul class="v2-tips">${tips}</ul>
        ${sections}
      </div>
    </div>`;
}

function aboutMarkup(model: TitleModel, images: ScreenHost['images']): string {
  const credits = model.credits
    .map((c) => `<div class="v2-credit"><span class="v2-credit-role">${esc(c.role)}</span><span class="v2-credit-text">${esc(c.text)}</span></div>`)
    .join('');
  return `
    <div class="v2-about-body">
      <div class="v2-about-hero">
        <div class="v2-about-emblem">${images['emblem'] ? `<img src="${esc(images['emblem'])}" alt="" draggable="false" />` : iconHtml(images, 'ui:objective', 34)}</div>
        <div>
          <div class="v2-eyebrow">ABOUT THIS PROJECT</div>
          <h3>${esc(model.title)} <span class="v2-about-ver">${esc(model.version)}</span></h3>
          <p class="v2-about-sub">${esc(model.enTitle)} — 原创非商业同人 · 写实生存重构</p>
        </div>
      </div>
      <div class="v2-about-notice v2-notice-warn"><span class="v2-badge-16">16+</span><p>${esc(model.contentWarning)}</p></div>
      <div class="v2-about-notice"><span class="v2-badge-ai">AI</span><p>${esc(model.aiVoiceNotice)}</p></div>
      <div class="v2-about-notice"><span class="v2-badge-fan">同人</span><p>${esc(model.fanDisclaimer)}</p></div>
      <h4 class="v2-about-h">制作名单 <em>CREDITS</em></h4>
      <div class="v2-credits">${credits}</div>
      <p class="v2-about-foot">全部美术、音乐、音效、文本与配音脚本均为原创或程序化/AI 构建期生成；运行时零外部请求。</p>
    </div>`;
}

/** Shared overlay used by title & select for "about" and "help". */
function overlayMarkup(tab: 'about' | 'help', titleModel: TitleModel | null, help: HelpModel, images: ScreenHost['images'], tabs: boolean): string {
  return `
    <div class="v2-overlay v2-about-overlay" data-about ${tabs ? '' : 'data-single'}>
      <div class="v2-overlay-scrim" data-about-close></div>
      <div class="v2-overlay-panel v2-about-panel" role="dialog" aria-modal="true" aria-label="${tab === 'about' ? '制作信息' : '操作说明'}">
        <header class="v2-overlay-head">
          <div>
            <div class="v2-eyebrow">${tab === 'about' ? 'PRODUCTION NOTES' : 'FIELD MANUAL'}</div>
            <h3>${tab === 'about' ? '制作信息与声明' : '操作说明与生存要点'}</h3>
          </div>
          <button type="button" class="v2-icon-btn" data-about-close aria-label="关闭">${iconHtml(images, 'ui:exit', 18)}</button>
        </header>
        ${tabs ? `<div class="v2-overlay-tabs" role="tablist">
          <button type="button" role="tab" data-about-tab="about" aria-selected="${tab === 'about'}" class="${tab === 'about' ? 'is-on' : ''}">制作信息</button>
          <button type="button" role="tab" data-about-tab="help" aria-selected="${tab === 'help'}" class="${tab === 'help' ? 'is-on' : ''}">操作说明</button>
        </div>` : ''}
        <div class="v2-overlay-body v2-scroll">
          ${tab === 'about' && titleModel ? aboutMarkup(titleModel, images) : helpMarkup(help)}
        </div>
        <footer class="v2-overlay-foot">
          <span class="v2-overlay-hint">Esc 关闭</span>
          <button type="button" class="v2-btn v2-btn-ghost v2-btn-sm" data-about-close>关闭</button>
        </footer>
      </div>
    </div>`;
}

/* --------------------------------- Title --------------------------------- */

export class TitleScreen implements ScreenController {
  readonly el: HTMLElement;
  private aboutTab: 'about' | 'help' | null = null;

  constructor(private readonly host: ScreenHost, private readonly model: TitleModel) {
    this.el = document.createElement('div');
    this.el.className = 'v2-screen v2-title';
    this.el.dataset.testid = 'title-screen';
    this.el.innerHTML = this.markup();
    this.bind();
    this.renderToggles();
  }

  private get settings(): Settings {
    return this.host.settings;
  }

  private markup(): string {
    const m = this.model;
    const img = this.host.images;
    return `
      <div class="v2-art-bg">${artLayer(img, 'title', 'v2-art-title', '暴风雨中的努布拉岛')}</div>
      <div class="v2-title-grain" aria-hidden="true"></div>
      <div class="v2-title-shade" aria-hidden="true"></div>
      <header class="v2-title-top">
        <div class="v2-brand">
          <span class="v2-brand-mark">${img['emblem'] ? `<img src="${esc(img['emblem'])}" alt="" draggable="false" />` : iconHtml(img, 'ui:objective', 26)}</span>
          <span class="v2-brand-text"><b>NUBLAR ISLAND</b><em>JURASSIC PARK · 1993</em></span>
        </div>
        <div class="v2-title-tools">
          <button type="button" class="v2-pill-toggle" data-testid="title-voice-toggle" data-act="voice" aria-pressed="true" aria-label="切换配音">
            <span class="v2-pt-ico" data-voice-ico></span><span data-voice-label>配音 开</span>
          </button>
          <button type="button" class="v2-pill-toggle" data-testid="title-sound-toggle" data-act="sound" aria-pressed="false" aria-label="切换声音">
            <span class="v2-pt-ico" data-sound-ico></span><span data-sound-label>声音 开</span>
          </button>
          <button type="button" class="v2-icon-btn v2-title-help-btn" data-act="help" aria-label="操作说明" title="操作说明">${iconHtml(img, 'ui:map', 18)}</button>
        </div>
      </header>
      <main class="v2-title-main">
        <div class="v2-title-kicker"><span class="v2-kline"></span>ISLA NUBLAR · 1993 · 16+ 写实生存惊悚</div>
        <h1 class="v2-title-h1">${esc(m.title)}</h1>
        <div class="v2-title-en">${esc(m.enTitle)}</div>
        <p class="v2-title-tag">${esc(m.tagline)}</p>
        <div class="v2-title-actions">
          <button type="button" class="v2-btn v2-btn-primary v2-btn-lg" data-testid="title-start" data-act="start">
            <span class="v2-btn-ico">${iconHtml(img, 'ui:objective', 18)}</span>
            <span class="v2-btn-stack"><b>开始冒险</b><em>NEW GAME</em></span>
          </button>
          <button type="button" class="v2-btn v2-btn-ghost v2-btn-lg" data-testid="title-continue" data-act="continue" ${m.canContinue ? '' : 'disabled'}>
            <span class="v2-btn-ico">${iconHtml(img, 'ui:save', 18)}</span>
            <span class="v2-btn-stack"><b>继续游戏</b><em>${m.canContinue ? `CONTINUE${m.lastCharacterName ? ` · ${esc(m.lastCharacterName)}` : ''}` : 'NO SAVE FOUND'}</em></span>
          </button>
          <button type="button" class="v2-btn v2-btn-text" data-testid="title-about" data-act="about">
            <span class="v2-btn-ico">${iconHtml(img, 'ui:archive', 16)}</span><span>制作信息</span>
          </button>
          <button type="button" class="v2-btn v2-btn-text" data-testid="title-help" data-act="help">
            <span class="v2-btn-ico">${iconHtml(img, 'ui:map', 16)}</span><span>操作说明</span>
          </button>
        </div>
        ${m.canContinue ? '' : '<p class="v2-title-nosave">尚无存档 · 开始一场新的求生行动</p>'}
      </main>
      <footer class="v2-title-foot">
        <div class="v2-title-notices">
          <p class="v2-notice-line v2-notice-warn" data-testid="title-warning"><span class="v2-badge-16">16+</span><span>${esc(m.contentWarning)}</span></p>
          <p class="v2-notice-line" data-testid="title-ai-notice"><span class="v2-badge-ai">AI</span><span>${esc(m.aiVoiceNotice)}</span></p>
          <p class="v2-notice-line v2-notice-dim" data-testid="title-fan-disclaimer"><span class="v2-badge-fan">同人</span><span>${esc(m.fanDisclaimer)}</span></p>
          <p class="v2-notice-compact">16+ 写实生存惊悚 · 含枪击/伤口/死亡演出 · AI 合成配音 · 原创非商业同人</p>
        </div>
        <div class="v2-title-ver"><span>${esc(m.version)}</span><span>NUBLAR ISLAND · NIGHTFALL</span><span>原创同人 · 程序化写实美术 / AI 配音</span></div>
      </footer>
      <div class="v2-overlay-host" hidden></div>`;
  }

  private bind(): void {
    this.el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      const tab = t.closest<HTMLElement>('[data-about-tab]');
      if (tab) {
        this.aboutTab = tab.dataset.aboutTab === 'help' ? 'help' : 'about';
        this.renderOverlay();
        return;
      }
      if (t.closest('[data-about-close]')) {
        if ((t.closest('[data-about-close]') as HTMLElement).classList.contains('v2-overlay-scrim')) {
          this.aboutTab = null;
          this.renderOverlay();
        } else if ((t.closest('[data-about-close]') as HTMLElement).closest('.v2-overlay-head, .v2-overlay-foot')) {
          this.aboutTab = null;
          this.renderOverlay();
        }
        return;
      }
      const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
      if (act === 'voice') this.toggleVoice();
      else if (act === 'sound') this.toggleSound();
      else if (act === 'start') this.host.hooks.onShowSelect('new');
      else if (act === 'continue') {
        if (this.model.canContinue) this.host.hooks.onShowSelect('continue');
      } else if (act === 'about') {
        this.aboutTab = 'about';
        this.renderOverlay();
      } else if (act === 'help') {
        this.aboutTab = 'help';
        this.renderOverlay();
      }
    });
  }

  private renderOverlay(): void {
    const hostEl = this.el.querySelector<HTMLElement>('.v2-overlay-host');
    if (!hostEl) return;
    if (!this.aboutTab) {
      hostEl.hidden = true;
      hostEl.innerHTML = '';
      return;
    }
    hostEl.hidden = false;
    hostEl.innerHTML = overlayMarkup(this.aboutTab, this.model, this.model.help, this.host.images, true);
  }

  private renderToggles(): void {
    const img = this.host.images;
    const s = this.settings;
    const voiceBtn = this.el.querySelector<HTMLElement>('[data-act="voice"]');
    if (voiceBtn) {
      const on = s.voiceEnabled !== false;
      voiceBtn.setAttribute('aria-pressed', String(on));
      voiceBtn.dataset.enabled = String(on);
      voiceBtn.classList.toggle('is-off', !on);
      voiceBtn.innerHTML = `<span class="v2-pt-ico">${iconHtml(img, on ? 'ui:radio' : 'ui:radio', 15)}</span><span data-voice-label>${on ? '配音 开' : '配音 关'}</span>`;
    }
    const soundBtn = this.el.querySelector<HTMLElement>('[data-act="sound"]');
    if (soundBtn) {
      const muted = !!s.muted;
      soundBtn.setAttribute('aria-pressed', String(!muted));
      soundBtn.dataset.enabled = String(!muted);
      soundBtn.classList.toggle('is-off', muted);
      soundBtn.innerHTML = `<span class="v2-pt-ico">${iconHtml(img, muted ? 'ui:storm' : 'ui:radio', 15)}</span><span data-sound-label>${muted ? '声音 关' : '声音 开'}</span>`;
    }
  }

  private toggleVoice(): void {
    const next = this.settings.voiceEnabled === false;
    this.host.applySettings({ voiceEnabled: next });
    this.renderToggles();
  }

  private toggleSound(): void {
    const next = !this.settings.muted;
    this.host.applySettings({ muted: next });
    this.renderToggles();
  }

  handleKey(e: KeyboardEvent): boolean {
    if (this.aboutTab) {
      if (e.key === 'Escape') {
        this.aboutTab = null;
        this.renderOverlay();
        return true;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        const onBtn = !!(e.target as HTMLElement | null)?.closest?.('button');
        return !onBtn;
      }
      return false;
    }
    // Keyboard-first title: Enter (when focus is not on a button) starts a new run.
    if (e.key === 'Enter') {
      const onBtn = !!(e.target as HTMLElement | null)?.closest?.('button');
      if (onBtn) return false;
      if (this.model.canContinue && (e.metaKey || e.ctrlKey)) {
        this.host.hooks.onShowSelect('continue');
      } else {
        this.host.hooks.onShowSelect('new');
      }
      return true;
    }
    return false;
  }

  refresh(): void {
    this.renderOverlay();
    this.renderToggles();
  }
}

/* -------------------------------- Select --------------------------------- */

class SelectScreen implements ScreenController {
  readonly el: HTMLElement;
  private chars: SelectCharacterModel[];
  private selected: CharacterId;
  private mode: 'new' | 'continue';
  private difficulty: Difficulty;
  private confirm: CharacterId | null = null;
  private helpOpen = false;

  constructor(private readonly host: ScreenHost, private readonly model: SelectModel) {
    this.chars = model.characters;
    this.mode = model.mode;
    const saved = this.chars.filter((c) => c.hasSave);
    const prefer = model.lastCharacter && this.chars.some((c) => c.id === model.lastCharacter) ? model.lastCharacter : undefined;
    if (this.mode === 'continue') {
      this.selected = (prefer && this.chars.find((c) => c.id === prefer)?.hasSave ? prefer : saved[0]?.id) ?? prefer ?? this.chars[0].id;
      const sel = this.charOf(this.selected);
      this.difficulty = sel?.saveDifficulty ?? model.difficulty;
    } else {
      this.selected = prefer ?? this.chars[0].id;
      this.difficulty = model.difficulty;
    }
    this.el = document.createElement('div');
    this.el.className = 'v2-screen v2-select';
    this.el.dataset.testid = 'select-screen';
    this.el.innerHTML = this.markup();
    this.bind();
  }

  private charOf(id: CharacterId): SelectCharacterModel | undefined {
    return this.chars.find((c) => c.id === id);
  }

  private get sel(): SelectCharacterModel {
    return this.charOf(this.selected) ?? this.chars[0];
  }

  private hasAnySave(): boolean {
    return this.chars.some((c) => c.hasSave);
  }

  private primaryLabel(): string {
    if (this.mode === 'continue') return this.sel.hasSave ? '继续游戏' : '该角色暂无存档';
    return this.sel.hasSave ? '开始新局（覆盖存档）' : '开始新局';
  }

  private markup(): string {
    const img = this.host.images;
    const c = this.sel;
    const mode = this.mode;
    const diff = this.difficulty;
    const rail = this.chars
      .map((ch) => {
        const active = ch.id === this.selected;
        return `
          <button type="button" class="v2-char-card ${active ? 'is-active' : ''}" data-char="${ch.id}" data-testid="char-card-${ch.id}" aria-pressed="${active}">
            <span class="v2-char-thumb">${portraitHtml(ch.portraitUrl, ch.name, '', ch.name)}</span>
            <span class="v2-char-meta">
              <b>${esc(ch.name)}</b>
              <em>${esc(ch.enName)}</em>
              <span>${esc(ch.role)}</span>
            </span>
            ${ch.hasSave ? `<span class="v2-char-save">${iconHtml(img, 'ui:save', 11)}存档</span>` : ''}
            ${active ? '<span class="v2-char-mark" aria-hidden="true"></span>' : ''}
          </button>`;
      })
      .join('');
    const diffPills = (['survival', 'hardcore'] as Difficulty[])
      .map((d) => {
        const on = diff === d;
        const info = DIFF_INFO[d];
        return `<button type="button" class="v2-diff-pill ${on ? 'is-on' : ''} ${d === 'hardcore' ? 'is-hard' : ''}" data-diff="${d}" data-testid="select-difficulty-${d}" aria-pressed="${on}">
          <b>${esc(info.name)}</b><em>${esc(info.en)}</em>
        </button>`;
      })
      .join('');
    const dInfo = DIFF_INFO[diff];
    const saveNote = c.hasSave
      ? `<div class="v2-save-note ${mode === 'continue' ? 'is-continue' : ''}">
          <span class="v2-save-ico">${iconHtml(img, 'ui:save', 14)}</span>
          <div><b>${mode === 'continue' ? '检测到存档' : '已有存档将被覆盖'}</b><span>${esc(c.saveSummary ?? '已有进行中的行动记录')}${c.saveDifficulty ? ` · ${esc(DIFFICULTY_SHORT[c.saveDifficulty])}` : ''}</span></div>
        </div>`
      : `<div class="v2-save-note v2-save-none"><span class="v2-save-ico">${iconHtml(img, 'ui:save', 14)}</span><div><b>尚无存档</b><span>开始新局后将在此角色槽自动存档。</span></div></div>`;
    const primaryDisabled = mode === 'continue' && !c.hasSave;
    let secondary = '';
    if (mode === 'new') {
      if (c.hasSave) secondary = `<button type="button" class="v2-btn v2-btn-ghost" data-act="continue-save" data-testid="select-continue-save"><span class="v2-btn-ico">${iconHtml(img, 'ui:save', 16)}</span><span class="v2-btn-stack"><b>继续该存档</b><em>CONTINUE · ${esc(DIFFICULTY_SHORT[c.saveDifficulty ?? 'survival'])}</em></span></button>`;
    } else {
      secondary = `<button type="button" class="v2-btn v2-btn-ghost" data-act="new-from-continue" data-testid="select-new-run"><span class="v2-btn-ico">${iconHtml(img, 'ui:objective', 16)}</span><span class="v2-btn-stack"><b>${c.hasSave ? '改开新局' : '开新局'}</b><em>${c.hasSave ? 'NEW GAME · 覆盖存档' : 'NEW GAME'}</em></span></button>`;
    }
    const diffNote = mode === 'continue' && c.hasSave
      ? `继续时沿用存档难度「${esc(DIFFICULTY_SHORT[c.saveDifficulty ?? diff])}」；切换难度仅对新局生效。`
      : dInfo.desc;
    return `
      <div class="v2-art-bg">${artLayer(img, 'select', 'v2-art-select', '选择幸存者')}</div>
      <div class="v2-title-shade v2-select-shade" aria-hidden="true"></div>
      <header class="v2-sel-head">
        <button type="button" class="v2-btn v2-btn-text v2-sel-back" data-act="back" data-testid="select-back"><span class="v2-btn-ico">${iconHtml(img, 'ui:exit', 16)}</span><span>返回标题</span></button>
        <div class="v2-sel-title">
          <div class="v2-eyebrow">SELECT SURVIVOR · 1993</div>
          <h2>选择幸存者</h2>
        </div>
        <div class="v2-sel-head-right">
          <div class="v2-sel-modes" role="tablist" aria-label="游戏模式">
            <button type="button" role="tab" class="${mode === 'new' ? 'is-on' : ''}" data-mode="new" data-testid="select-mode-new" aria-selected="${mode === 'new'}">新游戏</button>
            <button type="button" role="tab" class="${mode === 'continue' ? 'is-on' : ''}" data-mode="continue" data-testid="select-mode-continue" aria-selected="${mode === 'continue'}" ${this.hasAnySave() ? '' : 'disabled'}>继续游戏</button>
          </div>
          <button type="button" class="v2-icon-btn" data-act="help" data-testid="select-help" aria-label="操作说明" title="操作说明">${iconHtml(img, 'ui:map', 18)}</button>
        </div>
      </header>
      <div class="v2-sel-body">
        <nav class="v2-sel-rail" aria-label="可选角色">${rail}</nav>
        <section class="v2-sel-detail v2-scroll" data-testid="select-detail">
          <div class="v2-sel-hero">
            <div class="v2-sel-portrait">${portraitHtml(c.portraitUrl, c.name, 'v2-sel-portrait-img', c.name)}</div>
            <div class="v2-sel-id">
              <div class="v2-sel-role"><span class="v2-kline"></span>${esc(c.role)}<em>${esc(c.enName)}</em></div>
              <h1 class="v2-sel-name">${esc(c.name)}</h1>
              <p class="v2-sel-tag">${esc(c.tagline)}</p>
              <blockquote class="v2-sel-quote">${quoteHtml(c.quote)}</blockquote>
            </div>
          </div>
          <p class="v2-sel-bio">${esc(c.bio)}</p>
          <div class="v2-sel-abilities">
            <div class="v2-ability">
              <span class="v2-ability-ico">${iconHtml(img, `skill:${c.id}`, 24)}</span>
              <div><div class="v2-ability-k"><b>主动技能</b><em>ACTIVE SKILL</em></div><h5>${esc(c.skillName)}</h5><p>${esc(c.skillDesc)}</p></div>
            </div>
            <div class="v2-ability">
              <span class="v2-ability-ico">${iconHtml(img, 'ui:stamina', 24)}</span>
              <div><div class="v2-ability-k"><b>被动特质</b><em>PASSIVE</em></div><h5>${esc(c.passiveName)}</h5><p>${esc(c.passiveDesc)}</p></div>
            </div>
          </div>
          <div class="v2-sel-loadout">
            <div class="v2-sel-load-title"><span>初始装备</span><em>STARTING LOADOUT</em></div>
            <div class="v2-load-chips">${c.startingLoadout.map((l) => `<span class="v2-chip">${esc(l)}</span>`).join('')}</div>
          </div>
          ${saveNote}
        </section>
      </div>
      <footer class="v2-sel-foot">
        <div class="v2-sel-diffbox">
          <div class="v2-diff-pills">${diffPills}</div>
          <p class="v2-diff-note" data-testid="select-difficulty-note">${esc(diffNote)}</p>
        </div>
        <div class="v2-sel-actions">
          ${secondary}
          <button type="button" class="v2-btn v2-btn-primary v2-btn-lg" data-act="start" data-testid="select-start" ${primaryDisabled ? 'disabled' : ''}>
            <span class="v2-btn-ico">${iconHtml(img, mode === 'continue' ? 'ui:save' : 'ui:objective', 18)}</span>
            <span class="v2-btn-stack"><b>${esc(this.primaryLabel())}</b><em>${mode === 'continue' ? 'CONTINUE RUN' : `NEW RUN · ${DIFF_INFO[diff].en}`}</em></span>
          </button>
        </div>
      </footer>
      ${this.confirm ? this.confirmMarkup() : ''}
      <div class="v2-overlay-host" ${this.helpOpen ? '' : 'hidden'}>${this.helpOpen ? overlayMarkup('help', null, this.model.help, img, false) : ''}</div>`;
  }

  private confirmMarkup(): string {
    const c = this.charOf(this.confirm!) ?? this.sel;
    const img = this.host.images;
    return `
      <div class="v2-overlay v2-confirm-overlay" data-testid="select-confirm">
        <div class="v2-overlay-scrim" data-act="cancel-confirm"></div>
        <div class="v2-overlay-panel v2-confirm-panel" role="alertdialog" aria-modal="true" aria-label="覆盖已有存档">
          <div class="v2-confirm-ico">${iconHtml(img, 'ui:danger', 30)}</div>
          <div class="v2-eyebrow">OVERWRITE SAVE</div>
          <h3>覆盖「${esc(c.name)}」的存档？</h3>
          <p>该角色已有一份进行中的行动记录：<b>${esc(c.saveSummary ?? '已有存档')}</b>。开始新局将<b>永久清除</b>这份存档（已解锁的图鉴、结局与日志会保留）。</p>
          <div class="v2-confirm-actions">
            <button type="button" class="v2-btn v2-btn-ghost" data-act="cancel-confirm" data-testid="select-confirm-cancel">取消</button>
            <button type="button" class="v2-btn v2-btn-danger" data-act="confirm-overwrite" data-testid="select-confirm-ok">${iconHtml(img, 'ui:danger', 16)}<span>确认覆盖并开始新局</span></button>
          </div>
        </div>
      </div>`;
  }

  private bind(): void {
    this.el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      const overlayBtn = t.closest('[data-about-close]');
      if (overlayBtn) {
        this.helpOpen = false;
        this.rerender();
        return;
      }
      const charBtn = t.closest<HTMLElement>('[data-char]');
      if (charBtn && !t.closest('.v2-confirm-overlay')) {
        const id = charBtn.dataset.char as CharacterId;
        if (id && id !== this.selected) {
          this.selected = id;
          if (this.mode === 'continue') {
            const c = this.charOf(id);
            this.difficulty = c?.saveDifficulty ?? this.difficulty;
          }
          this.rerender();
        }
        return;
      }
      const modeBtn = t.closest<HTMLElement>('[data-mode]');
      if (modeBtn) {
        const next = modeBtn.dataset.mode === 'continue' ? 'continue' : 'new';
        if (next === 'continue' && !this.hasAnySave()) return;
        if (next !== this.mode) {
          this.mode = next;
          if (next === 'continue') {
            const cur = this.sel;
            if (!cur.hasSave) {
              const first = this.chars.find((c) => c.hasSave);
              if (first) this.selected = first.id;
            }
            const c = this.sel;
            this.difficulty = c.saveDifficulty ?? this.difficulty;
          }
          this.rerender();
        }
        return;
      }
      const diffBtn = t.closest<HTMLElement>('[data-diff]');
      if (diffBtn) {
        const d = diffBtn.dataset.diff as Difficulty;
        if (d && d !== this.difficulty) {
          this.difficulty = d;
          this.rerender();
        }
        return;
      }
      const aboutTab = t.closest<HTMLElement>('[data-about-tab]');
      if (aboutTab) return;
      const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
      if (!act) return;
      if (act === 'back') {
        if (this.helpOpen) {
          this.helpOpen = false;
          this.rerender();
        } else this.host.hooks.onShowTitle();
      } else if (act === 'help') {
        this.helpOpen = true;
        this.rerender();
      } else if (act === 'start') {
        this.primary();
      } else if (act === 'continue-save') {
        const c = this.sel;
        if (c.hasSave) this.host.hooks.onStartRun(c.id, c.saveDifficulty ?? this.difficulty, 'continue');
      } else if (act === 'new-from-continue') {
        const c = this.sel;
        if (c.hasSave) {
          this.confirm = c.id;
          this.rerender();
        } else this.host.hooks.onStartRun(c.id, this.difficulty, 'new');
      } else if (act === 'cancel-confirm') {
        this.confirm = null;
        this.rerender();
      } else if (act === 'confirm-overwrite') {
        const id = this.confirm ?? this.selected;
        this.confirm = null;
        this.host.hooks.onStartRun(id, this.difficulty, 'new');
      }
    });
  }

  private primary(): void {
    const c = this.sel;
    if (this.mode === 'continue') {
      if (!c.hasSave) return;
      this.host.hooks.onStartRun(c.id, c.saveDifficulty ?? this.difficulty, 'continue');
      return;
    }
    if (c.hasSave) {
      this.confirm = c.id;
      this.rerender();
      return;
    }
    this.host.hooks.onStartRun(c.id, this.difficulty, 'new');
  }

  private rerender(): void {
    this.el.innerHTML = this.markup();
  }

  handleKey(e: KeyboardEvent): boolean {
    const target = e.target as HTMLElement | null;
    const onButton = !!target?.closest?.('button, input, select, textarea');
    if (e.key === 'Escape') {
      if (this.helpOpen) {
        this.helpOpen = false;
        this.rerender();
      } else if (this.confirm) {
        this.confirm = null;
        this.rerender();
      } else {
        this.host.hooks.onShowTitle();
      }
      return true;
    }
    if (this.confirm || this.helpOpen) {
      if (e.key === 'Enter' && this.confirm && !onButton) {
        const id = this.confirm;
        this.confirm = null;
        this.host.hooks.onStartRun(id, this.difficulty, 'new');
        return true;
      }
      return e.key === ' ' || e.key === 'Enter';
    }
    const idx = this.chars.findIndex((c) => c.id === this.selected);
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      this.selected = this.chars[(idx - 1 + this.chars.length) % this.chars.length].id;
      if (this.mode === 'continue') this.difficulty = this.sel.saveDifficulty ?? this.difficulty;
      this.rerender();
      return true;
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      this.selected = this.chars[(idx + 1) % this.chars.length].id;
      if (this.mode === 'continue') this.difficulty = this.sel.saveDifficulty ?? this.difficulty;
      this.rerender();
      return true;
    }
    if (/^[1-4]$/.test(e.key)) {
      const c = this.chars[Number(e.key) - 1];
      if (c) {
        this.selected = c.id;
        if (this.mode === 'continue') this.difficulty = c.saveDifficulty ?? this.difficulty;
        this.rerender();
      }
      return true;
    }
    if (e.key === 'Enter' && !onButton) {
      this.primary();
      return true;
    }
    return false;
  }
}

/* -------------------------- Prologue / chapter --------------------------- */

class TimedDismissScreen implements ScreenController {
  readonly el: HTMLElement;
  private resolveFn: (() => void) | null = null;
  private resolved = false;
  private readonly shownAt = performance.now();
  private readonly guardMs: number;

  constructor(
    private readonly host: ScreenHost,
    kind: 'prologue' | 'chapter',
    model: PrologueModel | ChapterCardModel,
    private readonly testId: string,
    guardMs = 350,
  ) {
    this.guardMs = guardMs;
    this.el = document.createElement('div');
    this.el.className = `v2-screen v2-cine v2-${kind}`;
    this.el.dataset.testid = testId;
    this.el.tabIndex = -1;
    this.el.innerHTML = kind === 'prologue' ? this.prologueMarkup(model as PrologueModel) : this.chapterMarkup(model as ChapterCardModel);
    this.el.addEventListener('click', () => this.continue());
  }

  private prologueMarkup(m: PrologueModel): string {
    const img = this.host.images;
    return `
      <div class="v2-art-bg">${artLayer(img, 'prologue', 'v2-art-prologue', m.title)}</div>
      <div class="v2-cine-shade" aria-hidden="true"></div>
      <div class="v2-cine-grain" aria-hidden="true"></div>
      <header class="v2-cine-top">
        <div class="v2-brand"><span class="v2-brand-mark">${img['emblem'] ? `<img src="${esc(img['emblem'])}" alt="" draggable="false" />` : iconHtml(img, 'ui:objective', 24)}</span><span class="v2-brand-text"><b>PROLOGUE</b><em>ISLA NUBLAR · 1993</em></span></div>
        <div class="v2-cine-voice">${iconHtml(img, m.voiceEnabled ? 'ui:radio' : 'ui:storm', 14)}<span>${m.voiceEnabled ? '语音旁白播放中' : '配音已关闭'}</span></div>
      </header>
      <div class="v2-pro-body v2-scroll">
        <div class="v2-pro-copy">
          <div class="v2-eyebrow"><span class="v2-kline"></span>PROLOGUE · 序章</div>
          <h1 class="v2-pro-title">${esc(m.title)}</h1>
          <div class="v2-pro-en">${esc(m.enTitle)}</div>
          <div class="v2-pro-rule"></div>
          <div class="v2-pro-text">${m.body.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
        </div>
      </div>
      <footer class="v2-cine-foot">
        <span class="v2-cine-hint"><span class="v2-key">空格</span> / 点击任意处 继续</span>
        <button type="button" class="v2-btn v2-btn-ghost v2-btn-sm v2-cine-continue" data-testid="prologue-continue" data-cine-next>${iconHtml(img, 'ui:objective', 14)}<span>继续</span></button>
      </footer>`;
  }

  private chapterMarkup(m: ChapterCardModel): string {
    const img = this.host.images;
    const art = m.artUrl || img[`chapter:${m.chapter}`] || '';
    return `
      <div class="v2-art-bg">${art ? `<img class="v2-art v2-art-chapter" src="${esc(art)}" alt="${esc(m.title)}" draggable="false" />` : `<div class="v2-art v2-art-fb v2-art-chapter" data-art="chapter:${m.chapter}"></div>`}</div>
      <div class="v2-cine-shade v2-chapter-shade" aria-hidden="true"></div>
      <div class="v2-cine-grain" aria-hidden="true"></div>
      <header class="v2-cine-top">
        <div class="v2-brand"><span class="v2-brand-mark">${img['emblem'] ? `<img src="${esc(img['emblem'])}" alt="" draggable="false" />` : iconHtml(img, 'ui:objective', 24)}</span><span class="v2-brand-text"><b>${esc(CHAPTER_EN[m.chapter])}</b><em>JURASSIC PARK · NIGHTFALL</em></span></div>
        <div class="v2-cine-voice">${iconHtml(img, m.voiceEnabled ? 'ui:radio' : 'ui:storm', 14)}<span>${m.voiceEnabled ? '语音旁白播放中' : '配音已关闭'}</span></div>
      </header>
      <div class="v2-chapter-body">
        <div class="v2-chapter-copy">
          <div class="v2-eyebrow"><span class="v2-kline"></span>${esc(m.label)} · ${esc(CHAPTER_EN[m.chapter])}</div>
          <h1 class="v2-chapter-title">${esc(m.title)}</h1>
          <div class="v2-chapter-en">${esc(m.enTitle)}</div>
          <div class="v2-pro-rule"></div>
          <p class="v2-chapter-tag">${esc(m.tagline)}</p>
        </div>
      </div>
      <footer class="v2-cine-foot">
        <span class="v2-cine-hint"><span class="v2-key">空格</span> / 点击任意处 继续</span>
        <button type="button" class="v2-btn v2-btn-ghost v2-btn-sm v2-cine-continue" data-testid="chapter-continue" data-cine-next>${iconHtml(img, 'ui:objective', 14)}<span>继续</span></button>
      </footer>`;
  }

  /** Promise that resolves when the player continues (or the screen is hidden). */
  wait(): Promise<void> {
    return new Promise((resolve) => {
      this.resolveFn = resolve;
    });
  }

  private continue(): void {
    if (this.resolved) return;
    if (performance.now() - this.shownAt < this.guardMs) return;
    this.finish();
  }

  private finish(): void {
    if (this.resolved) return;
    this.resolved = true;
    const fn = this.resolveFn;
    this.resolveFn = null;
    fn?.();
  }

  handleKey(e: KeyboardEvent): boolean {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      this.continue();
      return true;
    }
    return false;
  }

  /** Force-resolve (hidePrologue / hideChapterCard / dispose). */
  cancel(): void {
    this.finish();
  }

  dispose(): void {
    this.finish();
  }
}

class PrologueScreen extends TimedDismissScreen {
  constructor(host: ScreenHost, model: PrologueModel) {
    super(host, 'prologue', model, 'prologue-screen');
  }
}

class ChapterCardScreen extends TimedDismissScreen {
  constructor(host: ScreenHost, model: ChapterCardModel) {
    super(host, 'chapter', model, 'chapter-screen');
  }
}

/* -------------------------------- exports -------------------------------- */

export function createTitleScreen(host: ScreenHost, model: TitleModel): TitleScreen {
  return new TitleScreen(host, model);
}

export function createSelectScreen(host: ScreenHost, model: SelectModel): SelectScreen {
  return new SelectScreen(host, model);
}

export function createPrologueScreen(host: ScreenHost, model: PrologueModel): { screen: PrologueScreen; promise: Promise<void> } {
  const screen = new PrologueScreen(host, model);
  return { screen, promise: screen.wait() };
}

export function createChapterCardScreen(host: ScreenHost, model: ChapterCardModel): { screen: ChapterCardScreen; promise: Promise<void> } {
  const screen = new ChapterCardScreen(host, model);
  return { screen, promise: screen.wait() };
}

export type { ChapterCardScreen, PrologueScreen, SelectScreen };
export { TimedDismissScreen };
