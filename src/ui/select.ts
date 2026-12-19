/**
 * Character select: four dossier cards, detail panel, save state, ending
 * badges and the restart confirmation.
 */
import {
  CHAPTER_COPY,
  CHARACTER_COPY,
  ENDINGS,
  PERSONAL_NODES,
} from '../content';
import { SCREEN_ART } from '../art/screens';
import {
  CHARACTER_IDS,
  ENDING_TIERS,
  type CharacterId,
  type EndingDef,
  type EndingTier,
  type EndingUnlockState,
} from '../game/types';
import type { SelectData, SlotInfo } from './contract';
import type { UiEnv } from './env';
import {
  chapterCn,
  characterNo,
  esc,
  fmtStamp,
  icon,
  portraitMarkup,
  qs,
  tierCopy,
} from './dom';

function endingDef(character: CharacterId, tier: EndingTier): EndingDef | undefined {
  return ENDINGS.find((e) => e.character === character && e.tier === tier);
}

function slotOf(data: SelectData, id: CharacterId): SlotInfo {
  return (
    data.slots[id] ?? {
      exists: false,
      endings: { dawn: false, survivor: false },
    }
  );
}

function nodeFlags(slot: SlotInfo): boolean[] {
  const arr = Array.isArray(slot.personalNodes) ? slot.personalNodes : [];
  return [Boolean(arr[0]), Boolean(arr[1]), Boolean(arr[2])];
}

function endingBadgesCompact(endings: EndingUnlockState): string {
  return ENDING_TIERS.map((tier) => {
    const on = !!endings[tier];
    const copy = tierCopy(tier);
    return `<span class="ui-ending-dot is-${tier} ${on ? 'is-on' : 'is-off'}" title="${copy.cn}${on ? '已解锁' : '未解锁'}">${icon(on ? 'check' : 'lock', 10)}<span>${copy.short}</span></span>`;
  }).join('');
}

export class SelectScreen {
  readonly root: HTMLElement;
  private readonly env: UiEnv;
  private data: SelectData | null = null;
  private selected: CharacterId = 'grant';
  private active = false;

  private bgEl: HTMLElement;
  private cardsEl: HTMLElement;
  private detailEl: HTMLElement;
  private modePill: HTMLElement;
  private subEl: HTMLElement;
  private confirmLayer: HTMLElement;
  private confirmText: HTMLElement;
  private confirmOk: HTMLButtonElement;
  private confirmCancel: HTMLButtonElement;
  private confirmOpen = false;
  private pendingRestart: CharacterId | null = null;

  constructor(stage: HTMLElement, env: UiEnv) {
    this.env = env;
    this.root = document.createElement('section');
    this.root.className = 'ui-select ui-screen ui-layer';
    this.root.dataset.testid = 'select-screen';
    this.root.hidden = true;
    this.root.setAttribute('aria-label', '选择角色');
    this.root.innerHTML = `
      <div class="ui-select-bg" aria-hidden="true"></div>
      <div class="ui-select-rain" aria-hidden="true"></div>
      <div class="ui-select-vignette" aria-hidden="true"></div>
      <div class="ui-select-grain" aria-hidden="true"></div>

      <header class="ui-select-head">
        <button type="button" class="ui-back-btn" data-testid="select-back">
          <span class="ui-back-ico" aria-hidden="true">${icon('arrowLeft', 16)}</span>
          <span class="ui-back-label"><b>返回标题</b><em>TITLE</em></span>
        </button>
        <div class="ui-select-heading">
          <div class="ui-kicker">CHOOSE YOUR SURVIVOR</div>
          <h1 class="ui-select-title">选择你的角色</h1>
        </div>
        <div class="ui-select-modebox">
          <span class="ui-mode-pill" data-mode-pill>新冒险</span>
          <span class="ui-select-sub" data-select-sub>四线并行 · 你选一人 · 整局锁定</span>
        </div>
      </header>

      <div class="ui-select-body">
        <div class="ui-select-cards" role="group" aria-label="角色列表"></div>
        <aside class="ui-select-detail" data-testid="char-detail" aria-live="polite"></aside>
      </div>

      <footer class="ui-select-foot">
        <span class="ui-select-foot-hint"><kbd>1</kbd>–<kbd>4</kbd> 选择 · <kbd>Enter</kbd> 开始 / 继续 · 点击角色卡查看档案</span>
        <span class="ui-select-foot-en">NUBLAR ISLAND · PERSONNEL FILES · 04 SURVIVORS</span>
      </footer>

      <div class="ui-confirm-layer" hidden>
        <div class="ui-confirm-scrim" data-confirm-cancel></div>
        <div class="ui-confirm-panel" data-testid="select-confirm" role="alertdialog" aria-modal="true" aria-labelledby="ui-select-confirm-title">
          <div class="ui-confirm-ico" aria-hidden="true">${icon('warning', 26)}</div>
          <div class="ui-kicker">OVERWRITE SAVE</div>
          <h2 class="ui-confirm-title" id="ui-select-confirm-title">重新开始冒险？</h2>
          <p class="ui-confirm-text" data-confirm-text></p>
          <div class="ui-confirm-actions">
            <button type="button" class="ui-btn ui-btn-ghost" data-testid="select-confirm-cancel" data-confirm-cancel>取消</button>
            <button type="button" class="ui-btn ui-btn-danger" data-testid="select-confirm-ok">${icon('restart', 16)}<span>确认重新开始</span></button>
          </div>
        </div>
      </div>
    `;

    this.bgEl = qs(this.root, '.ui-select-bg');
    this.cardsEl = qs(this.root, '.ui-select-cards');
    this.detailEl = qs(this.root, '.ui-select-detail');
    this.modePill = qs(this.root, '[data-mode-pill]');
    this.subEl = qs(this.root, '[data-select-sub]');
    this.confirmLayer = qs(this.root, '.ui-confirm-layer');
    this.confirmText = qs(this.root, '[data-confirm-text]');
    this.confirmOk = qs<HTMLButtonElement>(this.root, '[data-testid="select-confirm-ok"]');
    this.confirmCancel = qs<HTMLButtonElement>(this.root, '[data-testid="select-confirm-cancel"]');

    qs<HTMLButtonElement>(this.root, '[data-testid="select-back"]').addEventListener('click', () => this.back());

    this.cardsEl.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      const card = target?.closest<HTMLElement>('[data-character]');
      if (!card) return;
      const id = card.dataset.character as CharacterId | undefined;
      if (!id || !CHARACTER_IDS.includes(id)) return;
      if (id !== this.selected) this.env.sound('click');
      this.select(id, false);
    });

    this.detailEl.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      const btn = target?.closest<HTMLButtonElement>('button');
      if (!btn || btn.disabled) return;
      const id = this.selected;
      const slot = this.data ? slotOf(this.data, id) : null;
      const testid = btn.dataset.testid ?? '';
      if (testid === `char-start-${id}`) {
        this.env.sound('confirm');
        this.env.hooks.onStartNew(id);
      } else if (testid === `char-continue-${id}`) {
        this.env.sound('confirm');
        this.env.hooks.onContinue(id);
      } else if (testid === `char-restart-${id}`) {
        this.env.sound('click');
        this.openConfirm(id);
      } else if (!slot) {
        /* noop */
      }
    });

    this.confirmLayer.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-testid="select-confirm-ok"]')) {
        this.confirmRestart();
        return;
      }
      if (target?.closest('[data-confirm-cancel]')) {
        this.closeConfirm();
        window.requestAnimationFrame(() => this.focusPrimary());
      }
    });

    window.addEventListener('resize', this.onResize, { passive: true });
    stage.appendChild(this.root);
  }

  isOpen(): boolean {
    return this.active;
  }

  show(data: SelectData): void {
    this.active = true;
    this.data = data;
    this.env.setMuted(!!data.muted);
    this.env.setVolume(typeof data.volume === 'number' ? data.volume : this.env.getVolume());
    this.bgEl.style.backgroundImage = `url("${SCREEN_ART.selectBgUrl}")`;
    this.root.classList.toggle('mode-continue', data.mode === 'continue');
    this.root.classList.toggle('mode-new', data.mode !== 'continue');

    const saved = CHARACTER_IDS.filter((id) => slotOf(data, id).exists);
    const last = data.lastCharacter && CHARACTER_IDS.includes(data.lastCharacter) ? data.lastCharacter : undefined;
    if (data.mode === 'continue') {
      this.modePill.textContent = '继续行动';
      this.modePill.classList.add('is-continue');
      this.subEl.textContent = saved.length
        ? `检测到 ${saved.length} 份存档 · 选择一名角色继续`
        : '尚无存档 · 请选择一名角色开始新冒险';
      this.selected = last && slotOf(data, last).exists ? last : (saved[0] ?? last ?? 'grant');
    } else {
      this.modePill.textContent = '新冒险';
      this.modePill.classList.remove('is-continue');
      this.subEl.textContent = '四线并行 · 你选一人 · 整局锁定';
      this.selected = last ?? 'grant';
    }

    this.closeConfirm();
    this.renderCards();
    this.renderDetail();
    this.root.hidden = false;
    this.detailEl.classList.remove('has-more', 'at-end');
    this.scrollDetailToTop();
    window.requestAnimationFrame(() => {
      this.updateDetailHint();
      this.focusPrimary();
    });
  }

  hide(): void {
    this.active = false;
    this.closeConfirm();
    this.root.hidden = true;
  }

  /* ----------------------------- rendering ----------------------------- */

  private renderCards(): void {
    const data = this.data;
    if (!data) return;
    this.cardsEl.innerHTML = CHARACTER_IDS.map((id) => this.cardHtml(id, data)).join('');
    this.syncCardSelection();
  }

  private cardHtml(id: CharacterId, data: SelectData): string {
    const copy = CHARACTER_COPY[id];
    const slot = slotOf(data, id);
    const endings = slot.endings ?? { dawn: false, survivor: false };
    const saved = slot.exists;
    const selected = id === this.selected;
    const status = saved ? `继续 · ${chapterCn(slot.chapter)}` : '新冒险';
    const portrait = SCREEN_ART.portraits[id];
    return `
      <button type="button" class="ui-char-card ${saved ? 'is-saved' : 'is-unsaved'} ${selected ? 'is-selected' : ''}"
        data-testid="char-card-${id}" data-character="${id}" data-selected="${selected ? 'true' : 'false'}"
        aria-pressed="${selected ? 'true' : 'false'}" aria-label="选择 ${esc(copy.name)}，${esc(copy.role)}，${esc(copy.difficultyLabel)}${saved ? '，有存档' : '，新冒险'}">
        <span class="ui-char-art">
          ${portraitMarkup(portrait, 'ui-char-portrait')}
          <span class="ui-char-art-shade"></span>
          <span class="ui-char-no">NO. ${characterNo(id)}</span>
          <span class="ui-char-role-mark">${esc(copy.role)}</span>
        </span>
        <span class="ui-char-body">
          <span class="ui-char-names">
            <span class="ui-char-name">${esc(copy.name)}</span>
            <em class="ui-char-en">${esc(copy.enName)}</em>
            <span class="ui-char-status ${saved ? 'is-save' : 'is-new'}">${saved ? icon('tape', 11) : icon('star', 11)}<span>${esc(status)}</span></span>
          </span>
          <span class="ui-char-role">
            <span class="ui-char-role-text">${esc(copy.role)}<i></i>${esc(copy.difficultyLabel)}</span>
            <span class="ui-char-endings" aria-label="已解锁结局">${endingBadgesCompact(endings)}</span>
          </span>
          <span class="ui-char-skill"><span class="ui-char-tag">技能</span><span class="ui-char-skilltext"><b>${esc(copy.skillName)}</b> · ${esc(copy.skillDesc)}</span></span>
          <span class="ui-char-goal"><span class="ui-char-tag">专属</span><span class="ui-char-goaltext">${esc(copy.personalGoal)}</span></span>
        </span>
      </button>
    `;
  }

  private syncCardSelection(): void {
    for (const card of Array.from(this.cardsEl.querySelectorAll<HTMLElement>('[data-character]'))) {
      const on = card.dataset.character === this.selected;
      card.classList.toggle('is-selected', on);
      card.dataset.selected = on ? 'true' : 'false';
      card.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  private renderDetail(): void {
    const data = this.data;
    if (!data) return;
    const id = this.selected;
    const copy = CHARACTER_COPY[id];
    const slot = slotOf(data, id);
    const saved = slot.exists;
    const flags = nodeFlags(slot);
    const nodes = PERSONAL_NODES[id] ?? [];
    const doneCount = flags.filter(Boolean).length;

    const badge = (tier: EndingTier): string => {
      const on = !!slot.endings?.[tier];
      const tcopy = tierCopy(tier);
      const def = endingDef(id, tier);
      return `
        <span class="ui-ending-badge is-${tier} ${on ? 'is-on' : 'is-off'}">
          <span class="ui-ending-badge-ico" aria-hidden="true">${icon(on ? 'check' : 'lock', 14)}</span>
          <span class="ui-ending-badge-text">
            <em>${tcopy.en} · ${tcopy.cn}</em>
            <b>${on ? esc(def?.title ?? tcopy.cn) : '未解锁'}</b>
          </span>
        </span>
      `;
    };

    const nodeRows = [0, 1, 2]
      .map((i) => {
        const done = !!flags[i];
        const title = nodes[i]?.title ?? `专属节点 ${i + 1}`;
        const chapter = nodes[i]?.chapter ?? i + 1;
        return `<span class="ui-node-row ${done ? 'is-done' : ''}">
          <span class="ui-node-mark" aria-hidden="true">${done ? icon('check', 11) : ''}</span>
          <span class="ui-node-ch">CH.${chapter}</span>
          <span class="ui-node-title">${esc(title)}</span>
          <span class="ui-node-state">${done ? '已完成' : '未完成'}</span>
        </span>`;
      })
      .join('');

    const chapterTitle = CHAPTER_COPY[slot.chapter ?? 1]?.title ?? '';
    const saveBlock = saved
      ? `
        <div class="ui-save-grid">
          <div><span>进度</span><b>${chapterCn(slot.chapter)} · ${esc(chapterTitle)}</b></div>
          <div><span>检查点</span><b>${esc(slot.checkpointLabel || '章节起点')}</b></div>
          <div><span>园区档案</span><b>${Number(slot.archivesCount ?? 0)} / 9</b></div>
          <div><span>专属节点</span><b>${doneCount} / 3</b></div>
          <div><span>最近更新</span><b>${esc(fmtStamp(slot.updatedAt) || '—')}</b></div>
        </div>`
      : `<p class="ui-save-empty">${icon('info', 14)}<span>尚无存档。开始后将自动在章节入口与检查点保存进度。</span></p>`;

    const actions = saved
      ? `
        <button type="button" class="ui-btn ui-btn-primary ui-btn-lg" data-testid="char-continue-${id}">
          <span class="ui-btn-ico" aria-hidden="true">${icon('play', 18)}</span>
          <span class="ui-btn-label"><b>继续冒险</b><em>CONTINUE · ${esc(chapterCn(slot.chapter))} ${esc(chapterTitle)}</em></span>
        </button>
        <button type="button" class="ui-btn ui-btn-secondary ui-btn-lg" data-testid="char-restart-${id}">
          <span class="ui-btn-ico" aria-hidden="true">${icon('restart', 17)}</span>
          <span class="ui-btn-label"><b>重新开始</b><em>RESTART FROM PROLOGUE</em></span>
        </button>`
      : `
        <button type="button" class="ui-btn ui-btn-primary ui-btn-lg" data-testid="char-start-${id}">
          <span class="ui-btn-ico" aria-hidden="true">${icon('play', 18)}</span>
          <span class="ui-btn-label"><b>开始冒险</b><em>ENTER THE ISLAND</em></span>
        </button>`;

    this.detailEl.dataset.character = id;
    this.detailEl.innerHTML = `
      <div class="ui-detail-body">
      <div class="ui-detail-scroll">
        <div class="ui-detail-head">
          <div class="ui-detail-thumb">
            ${portraitMarkup(SCREEN_ART.portraits[id])}
            <span class="ui-detail-thumb-frame" aria-hidden="true"></span>
          </div>
          <div class="ui-detail-id">
            <div class="ui-detail-file"><span>CHARACTER FILE</span><b>NO. ${characterNo(id)} / 04</b></div>
            <h2 class="ui-detail-name">${esc(copy.name)}</h2>
            <div class="ui-detail-en">${esc(copy.enName)}</div>
            <div class="ui-detail-role"><span>${esc(copy.role)}</span><i aria-hidden="true"></i><span>${esc(copy.difficultyLabel)}</span></div>
          </div>
        </div>

        <p class="ui-detail-tagline">${esc(copy.tagline)}</p>
        <blockquote class="ui-detail-quote">${esc(copy.quote)}</blockquote>

        <div class="ui-detail-combat">
          <div class="ui-detail-row">
            <span class="ui-detail-label">${icon('claw', 14)}<span>普攻</span><em>ATTACK</em></span>
            <div class="ui-detail-rowtext"><b>${esc(copy.attackName)}</b><span>${esc(copy.attackDesc)}</span></div>
          </div>
          <div class="ui-detail-row is-skill">
            <span class="ui-detail-label">${icon('spark', 14)}<span>技能</span><em>SKILL</em></span>
            <div class="ui-detail-rowtext"><b>${esc(copy.skillName)}</b><span>${esc(copy.skillDesc)}</span></div>
          </div>
          <div class="ui-detail-row">
            <span class="ui-detail-label">${icon('star', 14)}<span>被动</span><em>PASSIVE</em></span>
            <div class="ui-detail-rowtext"><b>${esc(copy.passiveName)}</b><span>${esc(copy.passiveDesc)}</span></div>
          </div>
        </div>

        <div class="ui-detail-goal">
          <div class="ui-detail-sec-head">
            <span class="ui-sec-title">${icon('compass', 13)}<span>专属目标</span><em>PERSONAL QUEST</em></span>
            <span class="ui-sec-count">${doneCount} / 3</span>
          </div>
          <p class="ui-detail-goaltext">${esc(copy.personalGoal)}</p>
          <div class="ui-node-list">${nodeRows}</div>
        </div>

        <div class="ui-detail-endings">
          <div class="ui-detail-sec-head">
            <span class="ui-sec-title">${icon('star', 13)}<span>结局收集</span><em>ENDINGS</em></span>
            <span class="ui-sec-count">${(slot.endings?.dawn ? 1 : 0) + (slot.endings?.survivor ? 1 : 0)} / 2 已解锁</span>
          </div>
          <div class="ui-ending-badges">${badge('dawn')}${badge('survivor')}</div>
        </div>

        <div class="ui-detail-save ${saved ? 'has-save' : ''}">
          <div class="ui-detail-sec-head">
            <span class="ui-sec-title">${icon('tape', 13)}<span>存档状态</span><em>SAVE DATA</em></span>
            <span class="ui-sec-count">${saved ? 'SAVE FOUND' : 'NO SAVE'}</span>
          </div>
          ${saveBlock}
        </div>
      </div>
      <div class="ui-detail-scrollhint" aria-hidden="true">${icon('chevron', 11)}<span>向下滑动查看完整档案</span></div>
      </div>
      <div class="ui-detail-actions">${actions}</div>
    `;
    const scroller = this.detailEl.querySelector<HTMLElement>('.ui-detail-scroll');
    if (scroller) scroller.addEventListener('scroll', this.onDetailScroll, { passive: true });
    window.requestAnimationFrame(() => this.updateDetailHint());
  }

  private onDetailScroll = (): void => {
    this.updateDetailHint();
  };

  private onResize = (): void => {
    if (this.active) this.updateDetailHint();
  };

  private updateDetailHint(): void {
    const scroller = this.detailEl.querySelector<HTMLElement>('.ui-detail-scroll');
    if (!scroller) return;
    const canScroll = scroller.scrollHeight > scroller.clientHeight + 4;
    const atEnd = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 12;
    this.detailEl.classList.toggle('has-more', canScroll);
    this.detailEl.classList.toggle('at-end', !canScroll || atEnd);
  }

  private scrollDetailToTop(): void {
    const scroller = this.detailEl.querySelector<HTMLElement>('.ui-detail-scroll');
    if (scroller) scroller.scrollTop = 0;
    this.updateDetailHint();
  }

  private focusPrimary(): void {
    const btn = this.detailEl.querySelector<HTMLButtonElement>('.ui-detail-actions .ui-btn-primary');
    if (btn && this.root.offsetParent !== null) {
      try {
        btn.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    }
  }

  /* ----------------------------- behaviour ----------------------------- */

  private select(id: CharacterId, focusAction: boolean): void {
    if (!this.data) return;
    this.selected = id;
    this.syncCardSelection();
    this.renderDetail();
    this.scrollDetailToTop();
    if (focusAction) {
      window.requestAnimationFrame(() => this.focusPrimary());
    }
  }

  private moveSelection(delta: number, focusAction: boolean): void {
    const idx = CHARACTER_IDS.indexOf(this.selected);
    const next = (idx + delta + CHARACTER_IDS.length) % CHARACTER_IDS.length;
    const id = CHARACTER_IDS[next];
    if (!id) return;
    this.env.sound('click');
    this.select(id, focusAction);
  }

  private primaryAction(): void {
    if (!this.data) return;
    const id = this.selected;
    const slot = slotOf(this.data, id);
    if (this.confirmOpen) return;
    if (slot.exists) {
      this.env.sound('confirm');
      this.env.hooks.onContinue(id);
    } else {
      this.env.sound('confirm');
      this.env.hooks.onStartNew(id);
    }
  }

  private back(): void {
    if (this.confirmOpen) {
      this.closeConfirm();
      return;
    }
    this.env.sound('back');
    this.env.hooks.onBackToTitle();
  }

  private openConfirm(id: CharacterId): void {
    const data = this.data;
    if (!data) return;
    const slot = slotOf(data, id);
    if (!slot.exists) return;
    const copy = CHARACTER_COPY[id];
    const chapterTitle = CHAPTER_COPY[slot.chapter ?? 1]?.title ?? '';
    this.pendingRestart = id;
    this.confirmOpen = true;
    this.confirmText.innerHTML = `将覆盖「<b>${esc(copy.name)}</b>」的当前存档（${esc(chapterCn(slot.chapter))} · ${esc(chapterTitle)}，检查点：${esc(slot.checkpointLabel || '章节起点')}）。<br />此操作无法撤销；已解锁的结局会保留。`;
    this.confirmLayer.hidden = false;
    window.requestAnimationFrame(() => {
      try {
        this.confirmCancel.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    });
  }

  private closeConfirm(): void {
    if (!this.confirmOpen && this.confirmLayer.hidden) return;
    this.confirmOpen = false;
    this.pendingRestart = null;
    this.confirmLayer.hidden = true;
  }

  private confirmRestart(): void {
    const id = this.pendingRestart;
    if (!id) return;
    this.confirmOpen = false;
    this.pendingRestart = null;
    this.confirmLayer.hidden = true;
    this.env.sound('confirm');
    this.env.hooks.onStartNew(id);
  }

  /** Returns true when the key was handled (and should be prevented). */
  handleKey(event: KeyboardEvent): boolean {
    if (!this.active) return false;
    if (this.confirmOpen) {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!event.repeat) {
          this.env.sound('back');
          this.closeConfirm();
          this.focusPrimary();
        }
        return true;
      }
      return false;
    }
    const target = event.target as HTMLElement | null;
    const key = event.key;
    if (key === 'Escape') {
      event.preventDefault();
      if (!event.repeat) this.back();
      return true;
    }
    if (key === 'ArrowRight' || key === 'ArrowDown') {
      event.preventDefault();
      if (!event.repeat) this.moveSelection(1, true);
      return true;
    }
    if (key === 'ArrowLeft' || key === 'ArrowUp') {
      event.preventDefault();
      if (!event.repeat) this.moveSelection(-1, true);
      return true;
    }
    if (/^[1-4]$/.test(key)) {
      event.preventDefault();
      if (event.repeat) return true;
      const id = CHARACTER_IDS[Number(key) - 1];
      if (id) {
        if (id !== this.selected) {
          this.env.sound('click');
          this.select(id, true);
        } else {
          this.focusPrimary();
        }
      }
      return true;
    }
    if (key === 'Enter' || key === ' ') {
      if (target?.closest('button, a, input, [role="button"]')) return false;
      event.preventDefault();
      if (!event.repeat) this.primaryAction();
      return true;
    }
    return false;
  }

  destroy(): void {
    window.removeEventListener('resize', this.onResize);
    this.root.remove();
  }
}
