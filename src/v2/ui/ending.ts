/**
 * v2.0 Ending screen (cinematic epilogue + read-aloud + stats) and Game Over.
 */
import type { EndingAction, EndingModel, GameOverAction, GameOverModel } from './contract';
import { artLayer, CHARACTER_BY_ID, DIFFICULTY_SHORT, esc, iconHtml, quoteHtml } from './dom';
import type { ScreenController, ScreenHost } from './host';

/* -------------------------------- Ending --------------------------------- */

export class EndingScreen implements ScreenController {
  readonly el: HTMLElement;
  private voicePlaying = false;
  private voiceKey: string | null = null;
  private pending = false;
  private pendingTimer = 0;
  private localStop = false;
  private finished = false;

  constructor(private readonly host: ScreenHost, private model: EndingModel) {
    this.el = document.createElement('div');
    this.el.className = 'v2-screen v2-ending';
    this.el.dataset.testid = 'ending-screen';
    this.el.innerHTML = this.markup();
    this.bind();
    if (this.voiceEnabled && model.autoRead) {
      // main.ts starts ending voice shortly after showEnding(); hold a pending
      // state so the button reads "停止朗读" immediately, with a fallback timeout.
      this.pending = true;
      this.pendingTimer = window.setTimeout(() => {
        this.pendingTimer = 0;
        this.pending = false;
        this.renderVoice();
      }, 1800);
    }
    this.renderVoice();
  }

  private get voiceEnabled(): boolean {
    return this.model.voiceEnabled !== false && this.host.settings.voiceEnabled !== false;
  }

  private matchesKey(key: string | null | undefined): boolean {
    if (key == null) return true;
    return key === this.model.voiceKey || key === 'ending' || key.startsWith('ending:') || key === `${this.model.character}:${this.model.tier}`;
  }

  private isActive(): boolean {
    if (!this.voiceEnabled) return false;
    if (this.pending) return true;
    if (!this.voicePlaying || this.localStop) return false;
    return this.matchesKey(this.voiceKey);
  }

  private markup(): string {
    const m = this.model;
    const img = this.host.images;
    const artUrl = m.artUrl || img[`ending:${m.character}:${m.tier}`] || '';
    const info = CHARACTER_BY_ID[m.character];
    const s = m.stats;
    const tierCls = m.tier === 'dawn' ? 'is-dawn' : 'is-survivor';
    const statRows: Array<[string, string, string, string]> = [
      ['击杀恐龙', String(s.kills), s.trexKilled ? '含霸王龙' : '含小型恐龙', 'ui:danger'],
      ['获救幸存者', `${s.npcsRescued} / ${s.npcsTotal}`, '岛上其他的人', 'ui:quest'],
      ['完成委托', `${s.sideQuestsDone} / ${s.sideQuestsTotal}`, '支线委托', 'ui:save'],
      ['收集档案', `${s.archives} / ${s.archivesTotal}`, '园区档案', 'ui:archive'],
      ['行动用时', s.playTime, DIFFICULTY_SHORT[s.difficulty] ?? s.difficulty, 'ui:clock'],
      ['结局档位', m.tierLabel, m.tier === 'dawn' ? '三枚专属节点齐备' : '仍有遗憾留存', 'ui:objective'],
    ];
    return `
      <div class="v2-art-bg">${artUrl ? `<img class="v2-art v2-art-ending" src="${esc(artUrl)}" alt="${esc(m.title)}" draggable="false" />` : artLayer(img, `ending:${m.character}:${m.tier}`, 'v2-art-ending', m.title)}</div>
      <div class="v2-ending-shade" aria-hidden="true"></div>
      <div class="v2-ending-grain" aria-hidden="true"></div>
      <div class="v2-ending-top">
        <div class="v2-brand"><span class="v2-brand-mark">${img['emblem'] ? `<img src="${esc(img['emblem'])}" alt="" draggable="false" />` : iconHtml(img, 'ui:objective', 24)}</span><span class="v2-brand-text"><b>ENDING · ${m.tier === 'dawn' ? 'DAWN' : 'SURVIVOR'}</b><em>JURASSIC PARK · NIGHTFALL</em></span></div>
        <div class="v2-ending-top-right"><span class="v2-ending-tier ${tierCls}">${iconHtml(img, 'ui:objective', 13)}${esc(m.tierLabel)}</span><span class="v2-ending-char">${esc(m.characterName)}</span></div>
      </div>
      <div class="v2-ending-scroll v2-scroll" data-testid="ending-scroll">
        <div class="v2-ending-content">
          <div class="v2-eyebrow v2-ending-eyebrow"><span class="v2-kline"></span>${esc(m.tier === 'dawn' ? 'THE SUN RISES' : 'THE ONES WHO MADE IT')} · ${esc(info?.en ?? m.character.toUpperCase())}</div>
          <h1 class="v2-ending-title" data-testid="ending-heading">${esc(m.title)}</h1>
          <p class="v2-ending-sub">${esc(m.subtitle)}</p>
          <blockquote class="v2-ending-quote">${quoteHtml(m.quote)}</blockquote>
          <div class="v2-ending-voice-row">
            <button type="button" class="v2-btn v2-ending-voice-btn" data-testid="ending-voice" data-ref="voiceBtn"></button>
            <span class="v2-ending-voice-note" data-testid="ending-voice-note" data-ref="note"></span>
          </div>
          <div class="v2-ending-body" data-testid="ending-body">${m.body.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
          ${m.epilogue.length ? `<section class="v2-ending-epilogue" data-testid="ending-epilogue"><div class="v2-ending-sec-head"><h4>${iconHtml(img, 'ui:archive', 14)}行动附记</h4><em>EPILOGUE</em></div>${m.epilogue.map((p) => `<p>${esc(p)}</p>`).join('')}</section>` : ''}
          <section class="v2-ending-stats" data-testid="ending-stats">
            <div class="v2-ending-sec-head"><h4>${iconHtml(img, 'ui:clock', 14)}行动记录</h4><em>RUN REPORT · ${esc(m.characterName)}</em></div>
            <div class="v2-ending-statgrid">
              ${statRows
                .map(
                  ([k, v, sub, ico]) => `<div class="v2-stat"><span class="v2-stat-ico">${iconHtml(img, ico, 16)}</span><div><span class="v2-stat-k">${esc(k)}</span><b class="v2-stat-v">${esc(v)}</b><em>${esc(sub)}</em></div></div>`,
                )
                .join('')}
            </div>
          </section>
          <p class="v2-ending-footnote">${iconHtml(img, 'ui:save', 13)}该结局已收录进图鉴；角色存档已结算清除，图鉴、结局与日志永久保留。本作全部人声为 AI 合成（Edge TTS），非真人配音。</p>
        </div>
      </div>
      <footer class="v2-ending-foot">
        <div class="v2-ending-foot-note"><span class="v2-kline"></span>${esc(m.tier === 'dawn' ? '黎明之后，还有人在等你回去。' : '活下来的人，会把这一夜讲下去。')}</div>
        <div class="v2-ending-actions">
          <button type="button" class="v2-btn v2-btn-ghost" data-testid="ending-select" data-act="select-other">${iconHtml(img, 'ui:map', 16)}<span class="v2-btn-stack"><b>选择其他角色</b><em>SWITCH SURVIVOR</em></span></button>
          <button type="button" class="v2-btn v2-btn-ghost" data-testid="ending-title" data-act="title">${iconHtml(img, 'ui:exit', 16)}<span class="v2-btn-stack"><b>返回标题</b><em>TITLE</em></span></button>
          <button type="button" class="v2-btn v2-btn-primary v2-btn-lg" data-testid="ending-replay" data-act="replay">${iconHtml(img, 'ui:objective', 18)}<span class="v2-btn-stack"><b>再玩一次</b><em>REPLAY · ${esc(DIFFICULTY_SHORT[m.stats.difficulty] ?? m.stats.difficulty)}</em></span></button>
        </div>
      </footer>`;
  }

  private ref<T extends HTMLElement = HTMLElement>(name: string): T {
    return this.el.querySelector<T>(`[data-ref="${name}"]`) as T;
  }

  private bind(): void {
    this.el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      if (t.closest('[data-testid="ending-voice"]')) {
        e.stopPropagation();
        this.onVoiceClick();
        return;
      }
      const act = t.closest<HTMLElement>('[data-act]')?.dataset.act as EndingAction | undefined;
      if (!act) return;
      this.stopForAction();
      this.host.hooks.onEndingAction(act);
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
    btn.setAttribute('aria-label', !enabled ? '配音已关闭' : active ? '停止朗读结局' : '朗读结局');
    btn.innerHTML = !enabled
      ? `${iconHtml(this.host.images, 'ui:radio', 16)}<span>配音已关闭</span>`
      : active
        ? `${iconHtml(this.host.images, 'ui:radio', 16)}<span>停止朗读</span>`
        : `${iconHtml(this.host.images, 'ui:radio', 16)}<span>朗读结局</span>`;
    if (note) {
      note.textContent = !enabled
        ? '配音已关闭 · 可在暂停设置或标题页开启'
        : active
          ? (this.model.autoRead ? '自动朗读中 · 可随时停止' : '正在朗读结局全文 · 可随时停止')
          : '点击朗读结局全文';
      note.dataset.state = state;
    }
    this.el.dataset.voice = state;
  }

  private onVoiceClick(): void {
    if (!this.voiceEnabled) return;
    if (this.isActive()) {
      const playing = this.voicePlaying || this.pending;
      this.clearPending();
      this.localStop = true;
      if (playing || this.voicePlaying) this.host.hooks.onVoiceStop();
      this.renderVoice();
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
    this.host.hooks.onVoicePlay('ending');
    this.renderVoice();
  }

  private stopForAction(): void {
    const wasActive = this.isActive() || this.voicePlaying || this.pending;
    this.clearPending();
    this.localStop = true;
    if (wasActive) this.host.hooks.onVoiceStop();
  }

  private clearPending(): void {
    if (this.pendingTimer) {
      window.clearTimeout(this.pendingTimer);
      this.pendingTimer = 0;
    }
    this.pending = false;
  }

  setVoicePlaying(playing: boolean, key?: string | null): void {
    this.voicePlaying = !!playing;
    this.voiceKey = key ?? null;
    this.localStop = false;
    this.clearPending();
    this.renderVoice();
  }

  handleKey(e: KeyboardEvent): boolean {
    // No accidental dismissals; ending actions are explicit buttons.
    return e.key === 'Escape';
  }

  dispose(): void {
    this.clearPending();
  }
}

/* ------------------------------- Game Over -------------------------------- */

export class GameOverScreen implements ScreenController {
  readonly el: HTMLElement;

  constructor(private readonly host: ScreenHost, private model: GameOverModel) {
    this.el = document.createElement('div');
    this.el.className = 'v2-screen v2-gameover';
    this.el.dataset.testid = 'gameover-screen';
    this.el.innerHTML = this.markup();
    this.bind();
  }

  private markup(): string {
    const m = this.model;
    const img = this.host.images;
    const s = m.stats;
    const stats: Array<[string, string, string]> = [
      ['行动用时', s.playTime, 'ui:clock'],
      ['击杀恐龙', String(s.kills), 'ui:danger'],
      ['收集档案', String(s.archives), 'ui:archive'],
      ['完成委托', String(s.sideQuestsDone), 'ui:quest'],
      ['获救幸存者', String(s.npcsRescued), 'ui:save'],
    ];
    return `
      <div class="v2-go-bg" aria-hidden="true"></div>
      <div class="v2-go-grain" aria-hidden="true"></div>
      <div class="v2-go-vignette" aria-hidden="true"></div>
      <div class="v2-go-top">
        <div class="v2-brand"><span class="v2-brand-mark">${img['emblem'] ? `<img src="${esc(img['emblem'])}" alt="" draggable="false" />` : iconHtml(img, 'ui:danger', 24)}</span><span class="v2-brand-text"><b>MISSION FAILED</b><em>JURASSIC PARK · NIGHTFALL</em></span></div>
        <span class="v2-go-region">${iconHtml(img, 'ui:map', 13)}第 ${m.chapter} 章 · ${esc(m.regionTitle)}</span>
      </div>
      <main class="v2-go-main">
        <div class="v2-go-mark">${iconHtml(img, 'ui:danger', 34)}</div>
        <div class="v2-eyebrow v2-go-eyebrow"><span class="v2-kline"></span>行动终止 · ${esc(m.characterName)} · ${esc(DIFFICULTY_SHORT[m.difficulty] ?? m.difficulty)}</div>
        <h1 class="v2-go-title">行动失败</h1>
        <p class="v2-go-msg" data-testid="gameover-message">${esc(m.message)}</p>
        <div class="v2-go-rule" aria-hidden="true"></div>
        <div class="v2-go-stats">
          ${stats.map(([k, v, ico]) => `<div class="v2-go-stat"><span>${iconHtml(img, ico, 15)}${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}
        </div>
        <p class="v2-go-note">${iconHtml(img, 'ui:save', 13)}${m.slotCleared ? '本次行动的存档槽已清空；图鉴、已解锁结局与日志会保留。' : '行动存档保留。'}${m.difficulty === 'hardcore' ? ' 硬核单命：没有应急针，倒下即结束。' : ' 应急针已耗尽——下次记得在安全屋补满。'}</p>
      </main>
      <footer class="v2-go-foot">
        <div class="v2-go-foot-note">雨还在下。努布拉岛不会记得你，但下一局会。</div>
        <div class="v2-go-actions">
          ${m.canSelectOther ? `<button type="button" class="v2-btn v2-btn-ghost" data-testid="gameover-select" data-act="select-other">${iconHtml(img, 'ui:map', 16)}<span class="v2-btn-stack"><b>更换角色</b><em>SWITCH SURVIVOR</em></span></button>` : ''}
          <button type="button" class="v2-btn v2-btn-ghost" data-testid="gameover-title" data-act="title">${iconHtml(img, 'ui:exit', 16)}<span class="v2-btn-stack"><b>返回标题</b><em>TITLE</em></span></button>
          <button type="button" class="v2-btn v2-btn-primary v2-btn-lg" data-testid="gameover-retry" data-act="retry">${iconHtml(img, 'ui:objective', 18)}<span class="v2-btn-stack"><b>重新挑战</b><em>RETRY · ${esc(m.characterName)}</em></span></button>
        </div>
      </footer>`;
  }

  private bind(): void {
    this.el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      const act = t.closest<HTMLElement>('[data-act]')?.dataset.act as GameOverAction | undefined;
      if (act) this.host.hooks.onGameOverAction(act);
    });
  }

  handleKey(e: KeyboardEvent): boolean {
    return e.key === 'Escape';
  }
}
