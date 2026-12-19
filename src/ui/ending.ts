/**
 * Ending screen: illustrated ending poster (3:4), epilogue text, personal
 * thread checklist, run stats, unlock state and the replay / switch / title
 * actions in a footer that stays reachable on short landscape screens.
 */
import { ARCHIVES, CHARACTER_COPY, ENDINGS, PERSONAL_NODES } from '../content';
import { SCREEN_ART } from '../art/screens';
import {
  ENDING_TIERS,
  type ArchiveDef,
  type EndingDef,
  type EndingTier,
} from '../game/types';
import type { EndingData } from './contract';
import type { UiEnv } from './env';
import {
  endingNo,
  esc,
  fmtTime,
  icon,
  qs,
  setHidden,
  setText,
  tierCopy,
} from './dom';

function findEnding(character: EndingData['character'], tier: EndingTier): EndingDef | undefined {
  return ENDINGS.find((e) => e.character === character && e.tier === tier);
}

export class EndingScreen {
  readonly root: HTMLElement;
  private readonly env: UiEnv;

  private ambientEl: HTMLElement;
  private scrollEl: HTMLElement;
  private artEl: HTMLImageElement;
  private cardEl: HTMLElement;
  private noEl: HTMLElement;
  private tierCnEl: HTMLElement;
  private tierEnEl: HTMLElement;
  private newRibbonEl: HTMLElement;
  private unlockCountEl: HTMLElement;
  private badgesEl: HTMLElement;
  private kickerEl: HTMLElement;
  private headingEl: HTMLElement;
  private subtitleEl: HTMLElement;
  private quoteEl: HTMLElement;
  private bodyEl: HTMLElement;
  private nodesEl: HTMLElement;
  private nodeCountEl: HTMLElement;
  private archivesStatEl: HTMLElement;
  private archivesSubEl: HTMLElement;
  private timeStatEl: HTMLElement;
  private deathsStatEl: HTMLElement;
  private unlockStatEl: HTMLElement;
  private archListEl: HTMLElement;
  private footerNoteEl: HTMLElement;
  private replayBtn: HTMLButtonElement;
  private selectBtn: HTMLButtonElement;
  private titleBtn: HTMLButtonElement;
  private voiceBtn: HTMLButtonElement;
  private voiceNoteEl: HTMLElement;

  private active = false;
  private data: EndingData | null = null;
  /* Voice-over state */
  private voiceEnabled = true;
  private voicePlaying = false;
  private voiceKey: string | null = null;
  private endingPending = false;
  private endingLocalStop = false;
  private endingPendingTimer = 0;

  constructor(stage: HTMLElement, env: UiEnv) {
    this.env = env;
    this.root = document.createElement('section');
    this.root.className = 'ui-ending ui-screen ui-layer';
    this.root.dataset.testid = 'ending-screen';
    this.root.hidden = true;
    this.root.setAttribute('aria-label', '结局');
    this.root.innerHTML = `
      <div class="ui-ending-ambient" aria-hidden="true"></div>
      <div class="ui-ending-rain" aria-hidden="true"></div>
      <div class="ui-ending-vignette" aria-hidden="true"></div>
      <div class="ui-ending-grain" aria-hidden="true"></div>

      <div class="ui-ending-scroll" data-ending-scroll>
        <div class="ui-ending-layout">
          <aside class="ui-ending-artcol">
            <div class="ui-ending-card" data-testid="ending-card">
              <img class="ui-ending-art" data-ending-art alt="" draggable="false" onerror="this.classList.add('is-broken')" />
              <span class="ui-ending-card-shade" aria-hidden="true"></span>
              <span class="ui-ending-card-frame" aria-hidden="true"></span>
              <div class="ui-ending-card-top"><span>ENDING</span><span data-ending-no>01 / 08</span></div>
              <div class="ui-ending-card-bottom"><span data-ending-tier-cn>黎明结局</span><em data-ending-tier-en>DAWN</em></div>
              <div class="ui-ending-new" data-testid="ending-new" data-ending-new hidden>${icon('star', 12)}<span>新结局解锁</span><em>NEW</em></div>
            </div>
            <div class="ui-ending-unlockbar">
              <div class="ui-ending-unlockhead">
                <span>结局收集</span><em>ENDINGS</em>
                <b data-ending-unlock-count>0 / 2 已解锁</b>
              </div>
              <div class="ui-ending-badges" data-ending-badges></div>
            </div>
          </aside>

          <main class="ui-ending-main">
            <header class="ui-ending-head">
              <div class="ui-ending-kicker"><span class="ui-kicker-dot" aria-hidden="true"></span><span data-ending-kicker>结局</span></div>
              <h1 class="ui-ending-heading" data-testid="ending-heading" data-ending-heading></h1>
              <p class="ui-ending-subtitle" data-ending-subtitle></p>
              <blockquote class="ui-ending-quote" data-ending-quote></blockquote>
              <div class="ui-ending-voice-row">
                <button type="button" class="ui-btn ui-btn-secondary ui-ending-voice" data-testid="ending-voice" aria-pressed="false" aria-label="朗读结局">
                  <span class="ui-btn-ico" aria-hidden="true"></span><span data-ending-voice-label>朗读结局</span>
                </button>
                <span class="ui-ending-voice-note" data-ending-voice-note>自动朗读结局全文</span>
              </div>
            </header>

            <div class="ui-ending-body" data-ending-body></div>

            <div class="ui-ending-sections">
              <section class="ui-ending-nodes">
                <div class="ui-ending-sec-head">
                  <span class="ui-sec-title">${icon('compass', 13)}<span>专属节点</span><em>PERSONAL THREAD</em></span>
                  <span class="ui-sec-count" data-ending-node-count>0 / 3</span>
                </div>
                <div class="ui-ending-node-list" data-ending-nodes></div>
              </section>

              <section class="ui-ending-stats">
                <div class="ui-ending-sec-head">
                  <span class="ui-sec-title">${icon('tape', 13)}<span>行动记录</span><em>RUN REPORT</em></span>
                  <span class="ui-sec-count">NUBLAR ISLAND</span>
                </div>
                <div class="ui-ending-stat-grid">
                  <div class="ui-ending-stat">
                    <span class="ui-ending-stat-ico" aria-hidden="true">${icon('tape', 16)}</span>
                    <em>园区档案</em>
                    <b data-ending-archives>0 / 9</b>
                    <span data-ending-archives-sub>已收集</span>
                  </div>
                  <div class="ui-ending-stat">
                    <span class="ui-ending-stat-ico" aria-hidden="true">${icon('clock', 16)}</span>
                    <em>行动用时</em>
                    <b data-ending-time>00:00</b>
                    <span>风暴夜至黎明</span>
                  </div>
                  <div class="ui-ending-stat">
                    <span class="ui-ending-stat-ico" aria-hidden="true">${icon('restart', 16)}</span>
                    <em>倒地次数</em>
                    <b data-ending-deaths>0</b>
                    <span>从检查点重来</span>
                  </div>
                  <div class="ui-ending-stat is-ending">
                    <span class="ui-ending-stat-ico" aria-hidden="true">${icon('star', 16)}</span>
                    <em>结局解锁</em>
                    <b data-ending-unlock-stat>0 / 2</b>
                    <span>本角色两档结局</span>
                  </div>
                </div>
                <div class="ui-ending-archlist" data-ending-archlist></div>
              </section>
            </div>
          </main>
        </div>
      </div>

      <div class="ui-ending-scroll-hint" data-ending-hint aria-hidden="true">${icon('chevron', 12)}<span>向下滑动查看行动记录</span></div>

      <footer class="ui-ending-footer">
        <div class="ui-ending-footer-note">
          <span class="ui-ending-footer-count" data-ending-footer-note>结局 0 / 2 已解锁</span>
          <em>JURASSIC PARK : NIGHTFALL</em>
        </div>
        <div class="ui-ending-actions">
          <button type="button" class="ui-btn ui-btn-primary ui-btn-lg ui-ending-replay" data-testid="ending-replay">
            <span class="ui-btn-ico" aria-hidden="true">${icon('restart', 17)}</span>
            <span class="ui-btn-label"><b>再玩一次</b><em>REPLAY</em></span>
          </button>
          <button type="button" class="ui-btn ui-btn-secondary ui-btn-lg ui-ending-select" data-testid="ending-select">
            <span class="ui-btn-ico" aria-hidden="true">${icon('users', 17)}</span>
            <span class="ui-btn-label"><b>选择其他角色</b><em>SWITCH SURVIVOR</em></span>
          </button>
          <button type="button" class="ui-btn ui-btn-ghost ui-btn-lg ui-ending-title" data-testid="ending-title">
            <span class="ui-btn-ico" aria-hidden="true">${icon('arrowLeft', 16)}</span>
            <span class="ui-btn-label"><b>返回标题</b><em>TITLE</em></span>
          </button>
        </div>
      </footer>
    `;

    this.ambientEl = qs(this.root, '.ui-ending-ambient');
    this.scrollEl = qs(this.root, '[data-ending-scroll]');
    this.artEl = qs<HTMLImageElement>(this.root, '[data-ending-art]');
    this.cardEl = qs(this.root, '[data-testid="ending-card"]');
    this.noEl = qs(this.root, '[data-ending-no]');
    this.tierCnEl = qs(this.root, '[data-ending-tier-cn]');
    this.tierEnEl = qs(this.root, '[data-ending-tier-en]');
    this.newRibbonEl = qs(this.root, '[data-ending-new]');
    this.unlockCountEl = qs(this.root, '[data-ending-unlock-count]');
    this.badgesEl = qs(this.root, '[data-ending-badges]');
    this.kickerEl = qs(this.root, '[data-ending-kicker]');
    this.headingEl = qs(this.root, '[data-ending-heading]');
    this.subtitleEl = qs(this.root, '[data-ending-subtitle]');
    this.quoteEl = qs(this.root, '[data-ending-quote]');
    this.bodyEl = qs(this.root, '[data-ending-body]');
    this.nodesEl = qs(this.root, '[data-ending-nodes]');
    this.nodeCountEl = qs(this.root, '[data-ending-node-count]');
    this.archivesStatEl = qs(this.root, '[data-ending-archives]');
    this.archivesSubEl = qs(this.root, '[data-ending-archives-sub]');
    this.timeStatEl = qs(this.root, '[data-ending-time]');
    this.deathsStatEl = qs(this.root, '[data-ending-deaths]');
    this.unlockStatEl = qs(this.root, '[data-ending-unlock-stat]');
    this.archListEl = qs(this.root, '[data-ending-archlist]');
    this.footerNoteEl = qs(this.root, '[data-ending-footer-note]');
    this.replayBtn = qs<HTMLButtonElement>(this.root, '[data-testid="ending-replay"]');
    this.selectBtn = qs<HTMLButtonElement>(this.root, '[data-testid="ending-select"]');
    this.titleBtn = qs<HTMLButtonElement>(this.root, '[data-testid="ending-title"]');
    this.voiceBtn = qs<HTMLButtonElement>(this.root, '[data-testid="ending-voice"]');
    this.voiceNoteEl = qs(this.root, '[data-ending-voice-note]');

    this.replayBtn.addEventListener('click', () => {
      if (!this.data) return;
      this.stopEndingVoice(true);
      this.env.sound('confirm');
      this.env.hooks.onReplay(this.data.character);
    });
    this.selectBtn.addEventListener('click', () => {
      this.stopEndingVoice(true);
      this.env.sound('click');
      this.env.hooks.onOpenSelect('new');
    });
    this.titleBtn.addEventListener('click', () => {
      this.stopEndingVoice(true);
      this.env.sound('back');
      this.env.hooks.onBackToTitle();
    });
    this.voiceBtn.addEventListener('click', () => this.onEndingVoiceClick());
    this.scrollEl.addEventListener('scroll', this.onScroll, { passive: true });
    window.addEventListener('resize', this.onResize, { passive: true });

    stage.appendChild(this.root);
  }

  private onScroll = (): void => {
    this.updateScrollHint();
  };

  private onResize = (): void => {
    if (this.active) this.updateScrollHint();
  };

  private updateScrollHint(): void {
    const el = this.scrollEl;
    const canScroll = el.scrollHeight > el.clientHeight + 6;
    const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 14;
    this.root.classList.toggle('has-more', canScroll);
    this.root.classList.toggle('at-end', !canScroll || atEnd);
  }

  isOpen(): boolean {
    return this.active;
  }

  show(data: EndingData): void {
    this.active = true;
    this.data = data;
    this.voiceEnabled = data.voiceEnabled !== false;
    this.endingPending = false;
    this.endingLocalStop = false;
    this.clearEndingPendingTimer();
    this.render(data);
    this.root.hidden = false;
    this.root.classList.remove('is-leaving');
    this.scrollEl.scrollTop = 0;
    this.root.classList.remove('has-more', 'at-end');
    window.requestAnimationFrame(() => {
      this.updateScrollHint();
      try {
        this.replayBtn.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    });
  }

  hide(): void {
    if (this.active && (this.isEndingVoiceActive() || this.endingPending)) {
      this.stopEndingVoice(true);
    } else {
      this.clearEndingPending();
      this.clearEndingPendingTimer();
      this.endingLocalStop = false;
    }
    this.active = false;
    this.voicePlaying = false;
    this.voiceKey = null;
    this.root.hidden = true;
  }

  /* ----------------------------- voice-over ----------------------------- */

  private clearEndingPendingTimer(): void {
    if (this.endingPendingTimer) {
      window.clearTimeout(this.endingPendingTimer);
      this.endingPendingTimer = 0;
    }
  }

  private clearEndingPending(): void {
    this.clearEndingPendingTimer();
    this.endingPending = false;
  }

  private isEndingVoiceActive(): boolean {
    if (!this.voiceEnabled) return false;
    if (this.endingPending) return true;
    if (!this.voicePlaying || this.endingLocalStop) return false;
    if (this.voiceKey == null) return true;
    return this.voiceKey.startsWith('ending:') || this.voiceKey === 'ending';
  }

  private onEndingVoiceClick(): void {
    if (!this.active || !this.voiceEnabled) return;
    if (this.isEndingVoiceActive()) {
      this.env.sound('click');
      this.stopEndingVoice(true);
      return;
    }
    this.env.sound('click');
    this.endingLocalStop = false;
    this.endingPending = true;
    this.clearEndingPendingTimer();
    this.endingPendingTimer = window.setTimeout(() => {
      this.endingPendingTimer = 0;
      this.endingPending = false;
      this.renderEndingVoice();
    }, 1600);
    this.env.hooks.onVoicePlay?.('ending');
    this.renderEndingVoice();
  }

  /** Stop ending narration; `alwaysNotify` makes footer actions call the hook unconditionally. */
  private stopEndingVoice(alwaysNotify = false): void {
    const active = this.isEndingVoiceActive();
    this.clearEndingPending();
    this.endingLocalStop = true;
    if (alwaysNotify || active) this.env.hooks.onVoiceStop?.();
    this.renderEndingVoice();
  }

  private renderEndingVoice(): void {
    const btn = this.voiceBtn;
    if (!btn) return;
    const enabled = this.voiceEnabled;
    const active = this.isEndingVoiceActive();
    const state = !enabled ? 'off' : active ? 'playing' : 'idle';
    btn.disabled = !enabled;
    btn.classList.toggle('is-playing', active);
    btn.classList.toggle('is-off', !enabled);
    btn.setAttribute('aria-pressed', String(active));
    btn.setAttribute('aria-label', !enabled ? '配音已关闭' : active ? '停止朗读结局' : '朗读结局');
    btn.dataset.state = state;
    btn.innerHTML = !enabled
      ? `<span class="ui-btn-ico" aria-hidden="true">${icon('micOff', 15)}</span><span data-ending-voice-label>配音已关闭</span>`
      : active
        ? `<span class="ui-btn-ico" aria-hidden="true">${icon('stop', 13)}</span><span data-ending-voice-label>停止朗读</span>`
        : `<span class="ui-btn-ico" aria-hidden="true">${icon('mic', 15)}</span><span data-ending-voice-label>朗读结局</span>`;
    if (this.voiceNoteEl) {
      this.voiceNoteEl.textContent = !enabled
        ? '配音已关闭 · 可在暂停页或标题页开启'
        : active
          ? '正在朗读结局全文 · 可随时停止'
          : '自动朗读结局全文';
      this.voiceNoteEl.dataset.state = state;
    }
    this.root.dataset.voice = state;
  }

  /** Called by the app when the audio engine reports actual voice playback state. */
  setVoicePlaying(playing: boolean, key?: string | null): void {
    this.voicePlaying = !!playing;
    this.voiceKey = key ?? null;
    this.endingLocalStop = false;
    this.clearEndingPending();
    this.renderEndingVoice();
  }

  private render(data: EndingData): void {
    const { character, tier, ending } = data;
    const copy = CHARACTER_COPY[character];
    const tcopy = tierCopy(tier);
    const art = SCREEN_ART.endingArt[character]?.[tier] ?? SCREEN_ART.endingArt[character]?.dawn ?? '';
    const unlocks = data.unlocks ?? { dawn: false, survivor: false };
    const unlockedCount = (unlocks.dawn ? 1 : 0) + (unlocks.survivor ? 1 : 0);

    this.root.dataset.character = character;
    this.root.dataset.tier = tier;
    this.root.dataset.new = data.isNewUnlock ? 'true' : 'false';
    if (art) {
      this.artEl.src = art;
      this.ambientEl.style.backgroundImage = `url("${art}")`;
    }
    this.cardEl.classList.toggle('is-new', !!data.isNewUnlock);
    setHidden(this.newRibbonEl, !data.isNewUnlock);
    setText(this.noEl, `${endingNo(character, tier)} / 08`);
    setText(this.tierCnEl, tcopy.cn);
    setText(this.tierEnEl, tcopy.en);

    setText(this.kickerEl, `结局 · ${copy?.name ?? character} · ${tcopy.cn}`);
    setText(this.headingEl, ending.title);
    setText(this.subtitleEl, ending.subtitle || '');
    setHidden(this.subtitleEl, !ending.subtitle);
    const quote = ending.quote ?? '';
    if (quote) {
      this.quoteEl.innerHTML = `<span>${esc(quote)}</span>`;
      setHidden(this.quoteEl, false);
    } else {
      setHidden(this.quoteEl, true);
    }
    const body = Array.isArray(ending.body) ? ending.body : [];
    this.bodyEl.innerHTML = body.map((p) => `<p>${esc(p)}</p>`).join('');

    /* personal nodes */
    const flags = Array.isArray(data.personalNodes) ? data.personalNodes : [];
    const titles = Array.isArray(data.personalTitles) ? data.personalTitles : [];
    const fallback = PERSONAL_NODES[character] ?? [];
    let done = 0;
    this.nodesEl.innerHTML = [0, 1, 2]
      .map((i) => {
        const ok = !!flags[i];
        if (ok) done += 1;
        const title = titles[i] || fallback[i]?.title || `专属节点 ${i + 1}`;
        return `<div class="ui-ending-node ${ok ? 'is-done' : 'is-missed'}">
          <span class="ui-ending-node-mark" aria-hidden="true">${ok ? icon('check', 12) : icon('close', 11)}</span>
          <span class="ui-ending-node-body"><b>${esc(title)}</b><em>${ok ? '已完成' : '未完成'}</em></span>
        </div>`;
      })
      .join('');
    setText(this.nodeCountEl, `${done} / 3`);

    /* archives + stats */
    const defs: ArchiveDef[] = (data.archiveDefs && data.archiveDefs.length ? data.archiveDefs : ARCHIVES).slice();
    defs.sort((a, b) => a.chapter - b.chapter || a.index - b.index);
    const collected = new Set(Array.isArray(data.archives) ? data.archives : []);
    const collectedDefs = defs.filter((d) => collected.has(d.id));
    const total = Math.max(data.archives?.length ?? 0, data.totalArchives || defs.length || 9);
    const got = collectedDefs.length || (data.archives?.length ?? 0);
    setText(this.archivesStatEl, `${got} / ${total}`);
    setText(this.archivesSubEl, got >= total ? '全部收集' : '已收集');
    setText(this.timeStatEl, fmtTime(data.timeMs));
    setText(this.deathsStatEl, String(Math.max(0, Math.round(Number(data.deaths) || 0))));
    setText(this.unlockStatEl, `${unlockedCount} / 2`);
    setText(this.unlockCountEl, `${unlockedCount} / 2 已解锁`);
    setText(this.footerNoteEl, `结局 ${unlockedCount} / 2 已解锁`);

    if (collectedDefs.length) {
      this.archListEl.innerHTML = `<span class="ui-ending-archlist-label">已收集档案</span>${collectedDefs
        .map((d) => `<span class="ui-ending-arch-chip">${icon('tape', 11)}<span>${esc(d.title)}</span></span>`)
        .join('')}`;
      setHidden(this.archListEl, false);
    } else {
      this.archListEl.innerHTML = `<span class="ui-ending-archlist-label">已收集档案</span><span class="ui-ending-arch-empty">本局未收集园区档案——它们不影响结局，但会补完这座公园的秘密。</span>`;
      setHidden(this.archListEl, false);
    }

    /* unlock badges */
    this.badgesEl.innerHTML = ENDING_TIERS.map((t) => {
      const def = findEnding(character, t);
      const tc = tierCopy(t);
      const on = !!unlocks[t];
      const isNew = !!data.isNewUnlock && data.tier === t;
      return `<span class="ui-ending-badge is-${t} ${on ? 'is-on' : 'is-off'} ${isNew ? 'is-new' : ''}">
        <span class="ui-ending-badge-ico" aria-hidden="true">${on ? icon('check', 13) : icon('lock', 12)}</span>
        <span class="ui-ending-badge-text"><em>${tc.en} · ${tc.cn}</em><b>${on ? esc(def?.title ?? tc.cn) : '未解锁'}</b></span>
        ${isNew ? '<span class="ui-ending-badge-new">NEW</span>' : ''}
      </span>`;
    }).join('');

    this.artEl.alt = `${copy?.name ?? ''} · ${tcopy.cn} · ${ending.title}`;
    this.renderEndingVoice();
  }

  destroy(): void {
    this.clearEndingPendingTimer();
    if (this.isEndingVoiceActive() || this.endingPending) this.env.hooks.onVoiceStop?.();
    this.scrollEl.removeEventListener('scroll', this.onScroll);
    window.removeEventListener('resize', this.onResize);
    this.root.remove();
  }
}
