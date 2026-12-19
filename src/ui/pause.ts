/**
 * Pause menu: resume / restart chapter / quit to title (with confirmations),
 * field manual, audio controls, personal-thread checklist and the 9 park
 * archive files (with an in-panel reader).
 */
import { ARCHIVES, CHAPTER_COPY, CHARACTER_COPY, PERSONAL_NODES } from '../content';
import { SCREEN_ART } from '../art/screens';
import type { ArchiveDef } from '../game/types';
import type { PauseData } from './contract';
import type { UiEnv } from './env';
import { chapterCn, clamp, esc, icon, portraitMarkup, qs, setHidden, setText } from './dom';

type ConfirmKind = 'restart' | 'quit';

export class PauseModal {
  readonly root: HTMLElement;
  private readonly env: UiEnv;
  private readonly onRequestHide: () => void;

  private panel: HTMLElement;
  private portraitEl: HTMLElement;
  private chapterEl: HTMLElement;
  private nameEl: HTMLElement;
  private roleEl: HTMLElement;
  private nodeListEl: HTMLElement;
  private nodeCountEl: HTMLElement;
  private archivesEl: HTMLElement;
  private archGridEl: HTMLElement;
  private archCountEl: HTMLElement;
  private archTotalEl: HTMLElement;
  private volumeInput: HTMLInputElement;
  private volumeValEl: HTMLElement;
  private muteBtn: HTMLButtonElement;
  private voiceToggleBtn: HTMLButtonElement;
  private archiveVoiceBtn: HTMLButtonElement;
  private archiveVoiceNoteEl: HTMLElement;
  private resumeBtn: HTMLButtonElement;
  private restartBtn: HTMLButtonElement;
  private quitBtn: HTMLButtonElement;
  private helpBtn: HTMLButtonElement;
  private lockedNoteEl: HTMLElement;
  private readerEl: HTMLElement;
  private readerKickerEl: HTMLElement;
  private readerTitleEl: HTMLElement;
  private readerSourceEl: HTMLElement;
  private readerBodyEl: HTMLElement;
  private readerCloseBtn: HTMLButtonElement;
  private confirmEl: HTMLElement;
  private confirmKickerEl: HTMLElement;
  private confirmTitleEl: HTMLElement;
  private confirmTextEl: HTMLElement;
  private confirmOkBtn: HTMLButtonElement;
  private confirmCancelBtn: HTMLButtonElement;

  private active = false;
  private data: PauseData | null = null;
  private archives: ArchiveDef[] = [];
  private collected = new Set<string>();
  private confirmKind: ConfirmKind | null = null;
  private confirmTrigger: HTMLElement | null = null;
  private readerOpen = false;
  private readerArchiveId: string | null = null;
  private locked = false;
  /* Voice-over state */
  private voiceEnabled = true;
  private voicePlaying = false;
  private voiceKey: string | null = null;
  private archiveReadingId: string | null = null;
  private archivePending = false;
  private archiveLocalStop = false;
  private archivePendingTimer = 0;

  constructor(stage: HTMLElement, env: UiEnv, onRequestHide: () => void) {
    this.env = env;
    this.onRequestHide = onRequestHide;
    this.root = document.createElement('div');
    this.root.className = 'ui-pause ui-layer';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="ui-pause-backdrop" aria-hidden="true"></div>
      <div class="ui-pause-rain" aria-hidden="true"></div>
      <div class="ui-pause-panel" data-testid="pause-modal" role="dialog" aria-modal="true" aria-labelledby="ui-pause-title">
        <div class="ui-pause-grain" aria-hidden="true"></div>
        <div class="ui-pause-frame" aria-hidden="true"></div>
        <div class="ui-pause-grid">
          <aside class="ui-pause-side">
            <div class="ui-pause-head">
              <div class="ui-kicker">ACTION SUSPENDED</div>
              <h1 class="ui-pause-title" id="ui-pause-title">暂停</h1>
              <div class="ui-pause-en">PAUSED</div>
              <div class="ui-pause-locked-note" data-pause-locked hidden>${icon('warning', 13)}<span>过场进行中，暂时无法离开</span></div>
            </div>
            <div class="ui-pause-identity">
              <div class="ui-pause-portrait" data-pause-portrait aria-hidden="true"></div>
              <div class="ui-pause-idtext">
                <div class="ui-pause-chapter" data-pause-chapter></div>
                <div class="ui-pause-name" data-pause-name></div>
                <div class="ui-pause-role" data-pause-role></div>
              </div>
            </div>
            <div class="ui-pause-nodes">
              <div class="ui-pause-sec-head"><span>专属节点</span><em>PERSONAL THREAD</em><b data-pause-node-count>0 / 3</b></div>
              <div class="ui-pause-node-list" data-pause-node-list></div>
            </div>
            <div class="ui-pause-audio">
              <div class="ui-pause-sec-head"><span>声音</span><em>AUDIO</em><b data-pause-volume-val>70%</b></div>
              <div class="ui-pause-audio-row">
                <button type="button" class="ui-pause-mute" data-testid="pause-mute" aria-pressed="false">
                  <span class="ui-pause-mute-ico" aria-hidden="true"></span><span data-pause-mute-label>静音</span>
                </button>
                <input type="range" class="ui-pause-range" data-testid="pause-volume" min="0" max="100" step="1" value="70" aria-label="音量" />
              </div>
              <div class="ui-pause-audio-voice">
                <button type="button" class="ui-pause-voice-toggle" data-testid="pause-voice-toggle" aria-pressed="true" aria-label="切换配音">
                  <span class="ui-pause-voice-ico" aria-hidden="true"></span><span data-pause-voice-label>配音 开</span><em>VOICE</em>
                </button>
              </div>
            </div>
            <div class="ui-pause-hint"><kbd>Esc</kbd><span>继续游戏</span><i aria-hidden="true"></i><span>进度已自动保存</span></div>
          </aside>

          <main class="ui-pause-main">
            <div class="ui-pause-actions">
              <button type="button" class="ui-btn ui-btn-primary ui-btn-lg ui-pause-resume" data-testid="pause-resume">
                <span class="ui-btn-ico" aria-hidden="true">${icon('play', 18)}</span>
                <span class="ui-btn-label"><b>继续游戏</b><em>RESUME</em></span>
              </button>
              <button type="button" class="ui-btn ui-btn-secondary ui-pause-restart" data-testid="pause-restart">
                <span class="ui-btn-ico" aria-hidden="true">${icon('restart', 16)}</span>
                <span class="ui-btn-label"><b>重开本章</b><em>RESTART</em></span>
              </button>
              <button type="button" class="ui-btn ui-btn-secondary ui-pause-quit" data-testid="pause-quit">
                <span class="ui-btn-ico" aria-hidden="true">${icon('exit', 16)}</span>
                <span class="ui-btn-label"><b>返回标题</b><em>TITLE</em></span>
              </button>
              <button type="button" class="ui-btn ui-btn-ghost ui-pause-help" data-testid="pause-help">
                <span class="ui-btn-ico" aria-hidden="true">${icon('book', 16)}</span>
                <span class="ui-btn-label"><b>操作说明</b><em>MANUAL</em></span>
              </button>
            </div>

            <section class="ui-pause-archives" data-testid="pause-archives">
              <div class="ui-pause-arch-head">
                <div class="ui-pause-arch-title">
                  <div class="ui-kicker">PARK ARCHIVES</div>
                  <h2>园区档案</h2>
                </div>
                <div class="ui-pause-arch-meta">
                  <span class="ui-pause-arch-count"><b data-pause-arch-count>0</b><i>/</i><span data-pause-arch-total>9</span></span>
                  <span class="ui-pause-arch-sub">点击已收集的档案阅读正文 · 不影响结局</span>
                </div>
              </div>
              <div class="ui-pause-arch-grid" data-pause-arch-grid></div>
            </section>
          </main>
        </div>

        <div class="ui-pause-reader" data-testid="pause-archive-reader" hidden role="dialog" aria-modal="true" aria-label="园区档案">
          <div class="ui-pause-reader-head">
            <div class="ui-pause-reader-heading">
              <div class="ui-kicker" data-reader-kicker>ARCHIVE</div>
              <h2 class="ui-pause-reader-title" data-reader-title></h2>
              <div class="ui-pause-reader-source" data-reader-source></div>
            </div>
            <button type="button" class="ui-icon-btn" data-testid="pause-archive-close" aria-label="关闭档案">${icon('close', 20)}</button>
          </div>
          <div class="ui-pause-reader-body" data-reader-body></div>
          <div class="ui-pause-reader-foot">
            <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm ui-pause-reader-back" data-reader-close>${icon('arrowLeft', 14)}<span>返回档案列表</span></button>
            <div class="ui-pause-reader-actions">
              <span class="ui-pause-reader-note" data-archive-voice-note>NUBLAR ISLAND · PARK ARCHIVE</span>
              <button type="button" class="ui-btn ui-btn-secondary ui-btn-sm ui-archive-voice" data-testid="archive-read-voice" aria-pressed="false" aria-label="朗读档案"></button>
            </div>
          </div>
        </div>
      </div>

      <div class="ui-pause-confirm" data-testid="pause-confirm" hidden role="alertdialog" aria-modal="true" aria-labelledby="ui-pause-confirm-title">
        <div class="ui-confirm-scrim" data-pause-confirm-cancel></div>
        <div class="ui-confirm-panel">
          <div class="ui-confirm-ico" aria-hidden="true">${icon('warning', 26)}</div>
          <div class="ui-kicker" data-confirm-kicker>CONFIRM</div>
          <h2 class="ui-confirm-title" id="ui-pause-confirm-title" data-pause-confirm-title></h2>
          <p class="ui-confirm-text" data-pause-confirm-text></p>
          <div class="ui-confirm-actions">
            <button type="button" class="ui-btn ui-btn-ghost" data-testid="pause-confirm-cancel" data-pause-confirm-cancel>取消</button>
            <button type="button" class="ui-btn ui-btn-danger" data-testid="pause-confirm-ok" data-pause-confirm-ok></button>
          </div>
        </div>
      </div>
    `;

    this.panel = qs(this.root, '[data-testid="pause-modal"]');
    this.portraitEl = qs(this.root, '[data-pause-portrait]');
    this.chapterEl = qs(this.root, '[data-pause-chapter]');
    this.nameEl = qs(this.root, '[data-pause-name]');
    this.roleEl = qs(this.root, '[data-pause-role]');
    this.nodeListEl = qs(this.root, '[data-pause-node-list]');
    this.nodeCountEl = qs(this.root, '[data-pause-node-count]');
    this.archivesEl = qs(this.root, '[data-testid="pause-archives"]');
    this.archGridEl = qs(this.root, '[data-pause-arch-grid]');
    this.archCountEl = qs(this.root, '[data-pause-arch-count]');
    this.archTotalEl = qs(this.root, '[data-pause-arch-total]');
    this.volumeInput = qs<HTMLInputElement>(this.root, '[data-testid="pause-volume"]');
    this.volumeValEl = qs(this.root, '[data-pause-volume-val]');
    this.muteBtn = qs<HTMLButtonElement>(this.root, '[data-testid="pause-mute"]');
    this.voiceToggleBtn = qs<HTMLButtonElement>(this.root, '[data-testid="pause-voice-toggle"]');
    this.archiveVoiceBtn = qs<HTMLButtonElement>(this.root, '[data-testid="archive-read-voice"]');
    this.archiveVoiceNoteEl = qs(this.root, '[data-archive-voice-note]');
    this.resumeBtn = qs<HTMLButtonElement>(this.root, '[data-testid="pause-resume"]');
    this.restartBtn = qs<HTMLButtonElement>(this.root, '[data-testid="pause-restart"]');
    this.quitBtn = qs<HTMLButtonElement>(this.root, '[data-testid="pause-quit"]');
    this.helpBtn = qs<HTMLButtonElement>(this.root, '[data-testid="pause-help"]');
    this.lockedNoteEl = qs(this.root, '[data-pause-locked]');
    this.readerEl = qs(this.root, '[data-testid="pause-archive-reader"]');
    this.readerKickerEl = qs(this.root, '[data-reader-kicker]');
    this.readerTitleEl = qs(this.root, '[data-reader-title]');
    this.readerSourceEl = qs(this.root, '[data-reader-source]');
    this.readerBodyEl = qs(this.root, '[data-reader-body]');
    this.readerCloseBtn = qs<HTMLButtonElement>(this.root, '[data-testid="pause-archive-close"]');
    this.confirmEl = qs(this.root, '[data-testid="pause-confirm"]');
    this.confirmKickerEl = qs(this.root, '[data-confirm-kicker]');
    this.confirmTitleEl = qs(this.root, '[data-pause-confirm-title]');
    this.confirmTextEl = qs(this.root, '[data-pause-confirm-text]');
    this.confirmOkBtn = qs<HTMLButtonElement>(this.root, '[data-testid="pause-confirm-ok"]');
    this.confirmCancelBtn = qs<HTMLButtonElement>(this.root, '[data-testid="pause-confirm-cancel"]');

    /* actions */
    this.resumeBtn.addEventListener('click', () => this.resume());
    this.restartBtn.addEventListener('click', () => {
      this.env.sound('click');
      this.openConfirm('restart', this.restartBtn);
    });
    this.quitBtn.addEventListener('click', () => {
      this.env.sound('click');
      this.openConfirm('quit', this.quitBtn);
    });
    this.helpBtn.addEventListener('click', () => {
      this.env.sound('click');
      this.env.openHelp(this.helpBtn);
    });
    this.muteBtn.addEventListener('click', () => this.toggleMute());
    this.volumeInput.addEventListener('input', () => this.onVolumeInput());
    this.voiceToggleBtn.addEventListener('click', () => this.toggleVoice());
    this.archiveVoiceBtn.addEventListener('click', () => this.onArchiveVoiceClick());

    /* archive grid */
    this.archGridEl.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      const tile = target?.closest<HTMLButtonElement>('[data-archive]');
      if (!tile || tile.disabled) return;
      const id = tile.dataset.archive;
      if (!id) return;
      const def = this.archives.find((a) => a.id === id);
      if (!def) return;
      this.env.sound('click');
      this.openReader(def, tile);
    });

    /* reader close */
    this.readerEl.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-reader-close]') || target?.closest('[data-testid="pause-archive-close"]')) {
        this.closeReader();
      }
    });

    /* confirm */
    this.confirmEl.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-testid="pause-confirm-ok"]')) {
        this.confirmAction();
        return;
      }
      if (target?.closest('[data-pause-confirm-cancel]')) {
        this.closeConfirm(true);
      }
    });

    stage.appendChild(this.root);
  }

  isOpen(): boolean {
    return this.active;
  }

  isSubmodalOpen(): boolean {
    return this.confirmKind !== null || this.readerOpen;
  }

  show(data: PauseData): void {
    this.active = true;
    this.data = data;
    this.locked = !!data.locked;
    this.env.setMuted(!!data.muted);
    this.env.setVolume(typeof data.volume === 'number' ? data.volume : this.env.getVolume());
    // main stops voice before opening pause; reset local playback state.
    this.voiceEnabled = data.voiceEnabled !== false;
    this.voicePlaying = false;
    this.voiceKey = null;
    this.archiveReadingId = null;
    this.archivePending = false;
    this.archiveLocalStop = false;
    this.clearArchivePendingTimer();
    this.closeReader(false, false);
    this.closeConfirm(false);
    this.render();
    this.root.hidden = false;
    // Restart panel entrance animation.
    this.panel.classList.remove('is-enter');
    void this.panel.offsetWidth;
    this.panel.classList.add('is-enter');
    window.requestAnimationFrame(() => {
      const target = this.locked ? this.archGridEl.querySelector<HTMLButtonElement>('button:not([disabled])') : this.resumeBtn;
      try {
        (target ?? this.panel).focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    });
  }

  hide(): void {
    this.active = false;
    // Closing the pause page must silence archive narration and reset the button.
    if (this.readerOpen || this.archivePending || this.archiveReadingId !== null || this.isCurrentArchiveKey(this.voiceKey)) {
      this.stopArchiveVoice(true);
    } else {
      this.clearArchivePending();
      this.archiveReadingId = null;
      this.archiveLocalStop = false;
      this.clearArchivePendingTimer();
    }
    this.closeReader(false, false);
    this.closeConfirm(false);
    this.root.hidden = true;
    this.voicePlaying = false;
    this.voiceKey = null;
    this.renderReaderVoice();
  }

  /* ----------------------------- rendering ----------------------------- */

  private render(): void {
    const data = this.data;
    if (!data) return;
    const copy = CHARACTER_COPY[data.character];
    const chapterTitle = CHAPTER_COPY[data.chapter]?.title ?? '';
    const muted = this.env.getMuted();

    this.root.dataset.character = data.character;
    this.root.dataset.chapter = String(data.chapter);
    this.root.dataset.locked = this.locked ? 'true' : 'false';
    this.panel.classList.toggle('is-locked', this.locked);
    this.portraitEl.innerHTML = portraitMarkup(SCREEN_ART.portraits[data.character]);
    setText(this.chapterEl, chapterTitle ? `${chapterCn(data.chapter)} · ${chapterTitle}` : chapterCn(data.chapter));
    setText(this.nameEl, copy?.name ?? '');
    setText(this.roleEl, copy?.role ?? '');

    /* personal nodes */
    const flags = Array.isArray(data.personalNodes) ? data.personalNodes : [];
    const titles = Array.isArray(data.personalTitles) ? data.personalTitles : [];
    const fallback = PERSONAL_NODES[data.character] ?? [];
    let done = 0;
    this.nodeListEl.innerHTML = [0, 1, 2]
      .map((i) => {
        const isDone = !!flags[i];
        if (isDone) done += 1;
        const node = fallback[i];
        const title = titles[i] || node?.title || `专属节点 ${i + 1}`;
        return `<div class="ui-pause-node ${isDone ? 'is-done' : ''}" data-testid="pause-node-${i}">
          <span class="ui-pause-node-mark" aria-hidden="true">${isDone ? icon('check', 11) : String(i + 1)}</span>
          <span class="ui-pause-node-body"><b>${esc(title)}</b><em>${chapterCn(node?.chapter ?? i + 1)}</em></span>
          <span class="ui-pause-node-state">${isDone ? '已完成' : '未完成'}</span>
        </div>`;
      })
      .join('');
    setText(this.nodeCountEl, `${done} / 3`);

    /* archives */
    const defs = (data.archiveDefs && data.archiveDefs.length ? data.archiveDefs : ARCHIVES).slice();
    defs.sort((a, b) => a.chapter - b.chapter || a.index - b.index);
    this.archives = defs;
    this.collected = new Set(Array.isArray(data.archives) ? data.archives : []);
    this.archGridEl.innerHTML = defs
      .map((def) => {
        const has = this.collected.has(def.id);
        const label = has ? `阅读档案：${def.title}` : `未收集档案 · ${chapterCn(def.chapter)} 第 ${def.index} 份`;
        return `<button type="button" class="ui-arch-tile ${has ? 'is-collected' : 'is-locked'}"
            data-testid="archive-item-${esc(def.id)}" data-archive="${esc(def.id)}" data-idx="${String(def.index).padStart(2, '0')}" ${has ? '' : 'disabled'} aria-label="${esc(label)}">
          <span class="ui-arch-tile-top"><span class="ui-arch-tile-ch">${esc(chapterCn(def.chapter))}</span><span class="ui-arch-tile-idx">${String(def.index).padStart(2, '0')}</span></span>
          <span class="ui-arch-tile-ico" aria-hidden="true">${has ? icon('tape', 19) : icon('lock', 15)}</span>
          <span class="ui-arch-tile-title">${has ? esc(def.title) : '未收集'}</span>
          <span class="ui-arch-tile-src">${has ? esc(def.source) : '园区档案尚未找到'}</span>
        </button>`;
      })
      .join('');
    const collectedCount = defs.filter((def) => this.collected.has(def.id)).length;
    setText(this.archCountEl, String(collectedCount));
    setText(this.archTotalEl, String(defs.length));

    /* locked state */
    setHidden(this.lockedNoteEl, !this.locked);
    for (const btn of [this.resumeBtn, this.restartBtn, this.quitBtn]) {
      btn.disabled = this.locked;
      btn.classList.toggle('is-disabled', this.locked);
    }
    if (this.locked) {
      this.resumeBtn.setAttribute('aria-disabled', 'true');
      this.restartBtn.setAttribute('aria-disabled', 'true');
      this.quitBtn.setAttribute('aria-disabled', 'true');
    } else {
      this.resumeBtn.removeAttribute('aria-disabled');
      this.restartBtn.removeAttribute('aria-disabled');
      this.quitBtn.removeAttribute('aria-disabled');
    }

    this.renderAudio(muted);
    this.renderVoiceToggle();
    this.renderReaderVoice();
  }

  private renderAudio(muted: boolean): void {
    const volume = clamp(this.env.getVolume(), 0, 1);
    const pct = Math.round(volume * 100);
    this.volumeInput.value = String(pct);
    this.volumeInput.style.setProperty('--fill', `${pct}%`);
    setText(this.volumeValEl, muted ? `已静音 · ${pct}%` : `${pct}%`);
    this.muteBtn.classList.toggle('is-muted', muted);
    this.muteBtn.setAttribute('aria-pressed', String(muted));
    this.muteBtn.setAttribute('aria-label', muted ? '取消静音' : '静音');
    this.muteBtn.innerHTML = `<span class="ui-pause-mute-ico" aria-hidden="true">${icon(muted ? 'soundOff' : 'soundOn', 16)}</span><span data-pause-mute-label>${muted ? '取消静音' : '静音'}</span>`;
    this.root.dataset.muted = muted ? 'true' : 'false';
    this.root.dataset.volume = volume.toFixed(2);
    this.panel.dataset.muted = muted ? 'true' : 'false';
    this.panel.dataset.volume = volume.toFixed(2);
  }

  /* ----------------------------- audio ----------------------------- */

  private toggleMute(): void {
    const next = !this.env.getMuted();
    this.env.setMuted(next);
    this.env.hooks.onMuteChange(next);
    this.renderAudio(next);
    this.env.sound('click');
  }

  private onVolumeInput(): void {
    const value = clamp(Number(this.volumeInput.value) / 100, 0, 1);
    this.env.setVolume(value);
    this.env.hooks.onVolumeChange(value);
    this.renderAudio(this.env.getMuted());
  }

  /* ----------------------------- voice-over ----------------------------- */

  private renderVoiceToggle(): void {
    const on = this.voiceEnabled;
    const b = this.voiceToggleBtn;
    b.classList.toggle('is-off', !on);
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', on ? '配音已开启，点击关闭' : '配音已关闭，点击开启');
    b.dataset.enabled = on ? 'true' : 'false';
    b.innerHTML = `<span class="ui-pause-voice-ico" aria-hidden="true">${icon(on ? 'mic' : 'micOff', 16)}</span><span data-pause-voice-label>${on ? '配音 开' : '配音 关'}</span><em>VOICE</em>`;
  }

  private renderReaderVoice(): void {
    const btn = this.archiveVoiceBtn;
    if (!btn) return;
    const enabled = this.voiceEnabled;
    const active = this.isArchiveVoiceActive();
    const state = !enabled ? 'off' : active ? 'playing' : 'idle';
    btn.disabled = !enabled;
    btn.classList.toggle('is-playing', active);
    btn.classList.toggle('is-off', !enabled);
    btn.setAttribute('aria-pressed', String(active));
    btn.setAttribute('aria-label', !enabled ? '配音已关闭' : active ? '停止朗读档案' : '朗读档案');
    btn.dataset.state = state;
    btn.innerHTML = !enabled
      ? `${icon('micOff', 14)}<span>配音已关闭</span>`
      : active
        ? `${icon('stop', 13)}<span>停止朗读</span>`
        : `${icon('mic', 14)}<span>朗读档案</span>`;
    if (this.archiveVoiceNoteEl) {
      this.archiveVoiceNoteEl.textContent = !enabled
        ? '配音已关闭 · 可在暂停页开启'
        : active
          ? '正在朗读档案…'
          : 'NUBLAR ISLAND · PARK ARCHIVE';
    }
    this.readerEl.dataset.voice = state;
  }

  private toggleVoice(): void {
    const next = !this.voiceEnabled;
    this.voiceEnabled = next;
    if (!next) {
      const wasActive = this.archivePending || this.archiveReadingId !== null || this.isCurrentArchiveKey(this.voiceKey);
      if (wasActive) this.stopArchiveVoice(true);
      this.voicePlaying = false;
      this.voiceKey = null;
    }
    this.env.hooks.onVoiceToggle?.(next);
    this.renderVoiceToggle();
    this.renderReaderVoice();
    this.env.sound('click');
  }

  private archiveKeyId(key: string | null | undefined): string | null {
    if (!key) return null;
    if (key.startsWith('archive:')) return key.slice('archive:'.length) || null;
    if (key.startsWith('ending:') || key.startsWith('speech:') || key.startsWith('radio:')) return null;
    return key;
  }

  private isCurrentArchiveKey(key: string | null | undefined): boolean {
    if (!this.readerOpen || !this.readerArchiveId) return false;
    return this.archiveKeyId(key) === this.readerArchiveId;
  }

  /** True while the current archive's narration is playing or has been requested. */
  private isArchiveVoiceActive(): boolean {
    if (!this.voiceEnabled || !this.readerOpen || !this.readerArchiveId) return false;
    if (this.archivePending) return true;
    if (!this.voicePlaying || this.archiveLocalStop) return false;
    if (this.voiceKey == null) return this.archiveReadingId === this.readerArchiveId;
    return this.isCurrentArchiveKey(this.voiceKey);
  }

  private onArchiveVoiceClick(): void {
    if (!this.readerOpen || !this.readerArchiveId || !this.voiceEnabled) return;
    if (this.isArchiveVoiceActive()) {
      this.env.sound('click');
      this.stopArchiveVoice(true);
      return;
    }
    const id = this.readerArchiveId;
    this.env.sound('click');
    this.archiveReadingId = id;
    this.archiveLocalStop = false;
    this.archivePending = true;
    this.clearArchivePendingTimer();
    this.archivePendingTimer = window.setTimeout(() => {
      this.archivePendingTimer = 0;
      this.archivePending = false;
      this.renderReaderVoice();
    }, 1600);
    this.env.hooks.onVoicePlay?.('archive', id);
    this.renderReaderVoice();
  }

  private clearArchivePendingTimer(): void {
    if (this.archivePendingTimer) {
      window.clearTimeout(this.archivePendingTimer);
      this.archivePendingTimer = 0;
    }
  }

  private clearArchivePending(): void {
    this.clearArchivePendingTimer();
    this.archivePending = false;
  }

  /** Stop archive narration (if any) and reset the reader button. */
  private stopArchiveVoice(notify: boolean): void {
    const active =
      this.archivePending ||
      this.archiveReadingId !== null ||
      (this.voicePlaying && this.isCurrentArchiveKey(this.voiceKey));
    this.clearArchivePending();
    this.archiveLocalStop = true;
    this.archiveReadingId = null;
    if (notify && active) this.env.hooks.onVoiceStop?.();
    this.renderReaderVoice();
  }

  /** Called by the app when the audio engine reports actual voice playback state. */
  setVoicePlaying(playing: boolean, key?: string | null): void {
    this.voicePlaying = !!playing;
    this.voiceKey = key ?? null;
    this.archiveLocalStop = false;
    this.clearArchivePending();
    if (playing) {
      if (this.voiceKey != null) {
        const id = this.archiveKeyId(this.voiceKey);
        this.archiveReadingId = id !== null ? id : null;
      }
      // key == null: keep the pending/requested archive id so an anonymous
      // playback start can still light up the current archive's button.
    } else {
      this.archiveReadingId = null;
    }
    this.renderReaderVoice();
  }

  /* ----------------------------- actions ----------------------------- */

  private resume(): void {
    if (!this.active || this.locked) return;
    this.env.sound('click');
    this.onRequestHide();
    this.env.hooks.onResume();
  }

  private openConfirm(kind: ConfirmKind, trigger: HTMLElement | null): void {
    if (this.locked) return;
    const data = this.data;
    if (!data) return;
    this.confirmKind = kind;
    this.confirmTrigger = trigger;
    const chapterTitle = CHAPTER_COPY[data.chapter]?.title ?? '';
    if (kind === 'restart') {
      setText(this.confirmKickerEl, 'RESTART CHAPTER');
      setText(this.confirmTitleEl, '重开本章？');
      this.confirmTextEl.innerHTML = `将重新开始「<b>${esc(chapterCn(data.chapter))} · ${esc(chapterTitle)}</b>」。本章尚未保存的进度会丢失，此操作无法撤销。`;
      this.confirmOkBtn.innerHTML = `${icon('restart', 16)}<span>确认重开本章</span>`;
    } else {
      setText(this.confirmKickerEl, 'RETURN TO TITLE');
      setText(this.confirmTitleEl, '返回标题？');
      this.confirmTextEl.innerHTML = '当前已保存的章节与检查点会保留，可从标题页的「继续游戏」接着行动。<br />尚未到达检查点的进度会丢失。';
      this.confirmOkBtn.innerHTML = `${icon('exit', 16)}<span>确认返回标题</span>`;
    }
    this.confirmEl.dataset.kind = kind;
    this.confirmEl.hidden = false;
    window.requestAnimationFrame(() => {
      try {
        this.confirmCancelBtn.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    });
  }

  private closeConfirm(focusBack: boolean): void {
    if (this.confirmKind === null && this.confirmEl.hidden) return;
    this.confirmKind = null;
    this.confirmEl.hidden = true;
    const trigger = this.confirmTrigger;
    this.confirmTrigger = null;
    if (focusBack && trigger && trigger.isConnected && trigger.offsetParent !== null) {
      try {
        trigger.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    }
  }

  private confirmAction(): void {
    const kind = this.confirmKind;
    if (!kind) return;
    this.confirmKind = null;
    this.confirmEl.hidden = true;
    this.env.sound(kind === 'restart' ? 'confirm' : 'back');
    this.onRequestHide();
    if (kind === 'restart') this.env.hooks.onRestartChapter();
    else this.env.hooks.onQuitToTitle();
  }

  /* ----------------------------- archive reader ----------------------------- */

  private openReader(def: ArchiveDef, trigger: HTMLElement | null): void {
    // Switching archives must silence the previous narration first.
    if (this.readerOpen && this.readerArchiveId && this.readerArchiveId !== def.id) {
      this.stopArchiveVoice(true);
    }
    this.clearArchivePending();
    this.clearArchivePendingTimer();
    this.archiveReadingId = null;
    this.archiveLocalStop = false;
    this.readerOpen = true;
    this.readerArchiveId = def.id;
    this.readerEl.dataset.archive = def.id;
    setText(this.readerKickerEl, `ARCHIVE ${String(def.index).padStart(2, '0')} · ${chapterCn(def.chapter)} · ${CHAPTER_COPY[def.chapter]?.enTitle ?? ''}`);
    setText(this.readerTitleEl, def.title);
    setText(this.readerSourceEl, `来源：${def.source}`);
    const paragraphs = String(def.body ?? '')
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => `<p>${esc(p)}</p>`)
      .join('');
    this.readerBodyEl.innerHTML = `
      <div class="ui-reader-doc">
        <div class="ui-reader-stamp" aria-hidden="true">NUBLAR ISLAND · PARK ARCHIVE</div>
        <div class="ui-reader-body-text">${paragraphs || '<p>（档案内容模糊不清。）</p>'}</div>
        <div class="ui-reader-sign">— 园区档案 · ${esc(chapterCn(def.chapter))} · 第 ${String(def.index).padStart(2, '0')} 份 —</div>
      </div>
    `;
    this.readerBodyEl.scrollTop = 0;
    this.readerEl.hidden = false;
    this.readerEl.dataset.triggerId = trigger?.dataset.archive ?? '';
    this.renderReaderVoice();
    window.requestAnimationFrame(() => {
      try {
        this.readerCloseBtn.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    });
  }

  private closeReader(focusBack = true, stopVoice = true): void {
    if (!this.readerOpen && this.readerEl.hidden) return;
    if (stopVoice) {
      const hadVoice =
        this.archivePending ||
        this.archiveReadingId !== null ||
        (this.voicePlaying && this.isCurrentArchiveKey(this.voiceKey));
      if (hadVoice) this.stopArchiveVoice(true);
      else {
        this.clearArchivePending();
        this.archiveReadingId = null;
        this.archiveLocalStop = false;
      }
    }
    const id = this.readerArchiveId;
    this.readerOpen = false;
    this.readerArchiveId = null;
    this.readerEl.hidden = true;
    this.renderReaderVoice();
    if (!focusBack) return;
    this.env.sound('back');
    if (id) {
      const tile = this.archGridEl.querySelector<HTMLButtonElement>(`[data-archive="${id}"]`);
      if (tile && tile.isConnected && tile.offsetParent !== null) {
        try {
          tile.focus({ preventScroll: true });
        } catch {
          /* ignore */
        }
      }
    }
  }

  /* ----------------------------- keyboard ----------------------------- */

  handleKey(event: KeyboardEvent): boolean {
    if (!this.active) return false;
    const key = event.key;

    if (this.confirmKind !== null) {
      if (key === 'Escape') {
        event.preventDefault();
        if (!event.repeat) {
          this.env.sound('back');
          this.closeConfirm(true);
        }
        return true;
      }
      return false;
    }

    if (this.readerOpen) {
      if (key === 'Escape') {
        event.preventDefault();
        if (!event.repeat) this.closeReader(true);
        return true;
      }
      return false;
    }

    if (key === 'Escape') {
      event.preventDefault();
      if (!event.repeat) this.resume();
      return true;
    }

    if (key === 'Enter' || key === ' ') {
      const target = event.target as HTMLElement | null;
      if (target?.closest('button, a, input, [role="button"]')) return false;
      event.preventDefault();
      if (!event.repeat) this.resume();
      return true;
    }

    return false;
  }

  destroy(): void {
    this.clearArchivePendingTimer();
    if (this.archivePending || this.archiveReadingId !== null || this.isCurrentArchiveKey(this.voiceKey)) {
      this.env.hooks.onVoiceStop?.();
    }
    this.root.remove();
  }
}
