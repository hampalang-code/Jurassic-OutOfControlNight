/**
 * In-game HUD: identity + health + skill/dodge state, objective and personal
 * thread, waypoint compass, interact prompt, stealth/danger indicators, radio
 * subtitle, archive counter and the pause button.
 *
 * `updateHud` is called every frame by the engine, so every field is diffed
 * against a cached value and only writes to the DOM when it meaningfully
 * changes (quantised cooldowns, rounded danger, etc.).
 */
import { CHAPTER_COPY, CHARACTER_COPY } from '../content';
import { SCREEN_ART } from '../art/screens';
import type { CharacterId, ChapterId } from '../game/types';
import type { HudState } from './contract';
import type { UiEnv } from './env';
import { chapterCn, clamp, icon, portraitMarkup, qs, setHidden, setText } from './dom';

const NO_RADIO = '\u0000';

export class HudView {
  readonly root: HTMLElement;
  private readonly env: UiEnv;

  private portraitEl: HTMLElement;
  private chapterEl: HTMLElement;
  private nameEl: HTMLElement;
  private roleEl: HTMLElement;
  private hpTrackEl: HTMLElement;
  private hpFillEl: HTMLElement;
  private hpNumEl: HTMLElement;
  private hpMaxEl: HTMLElement;
  private skillChipEl: HTMLElement;
  private skillNameEl: HTMLElement;
  private skillStateEl: HTMLElement;
  private dodgeChipEl: HTMLElement;
  private dodgeStateEl: HTMLElement;
  private stealthEl: HTMLElement;
  private huntedEl: HTMLElement;
  private objectiveEl: HTMLElement;
  private objectiveDetailEl: HTMLElement;
  private personalEl: HTMLElement;
  private personalMarkEl: HTMLElement;
  private personalTitleEl: HTMLElement;
  private personalHintEl: HTMLElement;
  private personalStateEl: HTMLElement;
  private waypointEl: HTMLElement;
  private arrowEl: HTMLElement;
  private distanceEl: HTMLElement;
  private archiveEl: HTMLElement;
  private archiveTotalEl: HTMLElement;
  private pauseBtn: HTMLButtonElement;
  private interactEl: HTMLElement;
  private interactTextEl: HTMLElement;
  private radioEl: HTMLElement;
  private radioSpeakerEl: HTMLElement;
  private radioTextEl: HTMLElement;

  // Diff caches
  private shown = false;
  private lastCharacter: CharacterId | null = null;
  private lastChapter: ChapterId | null = null;
  private lastChapterTitle = '';
  private lastSkillName = '';
  private lastHpShown = -1;
  private lastMaxHp = -1;
  private lastHpRatio = -1;
  private lastSkillTenths = -2;
  private lastDodgeTenths = -2;
  private lastObjective = '\u0000';
  private lastObjectiveDetail = '\u0000';
  private lastPersonalTitle = '\u0000';
  private lastPersonalHint = '\u0000';
  private lastPersonalDone: boolean | null = null;
  private lastPersonalVisible: boolean | null = null;
  private lastWaypointKey = '\u0000';
  private lastInteract = '\u0000';
  private lastHidden: boolean | null = null;
  private lastDangerQ = -1;
  private lastRadioKey = NO_RADIO;
  private lastArchiveCount = -1;
  private lastArchiveTotal = -1;
  private lastMuted: boolean | null = null;
  private hitTimer = 0;

  constructor(stage: HTMLElement, env: UiEnv) {
    this.env = env;
    this.root = document.createElement('div');
    this.root.className = 'ui-hud ui-layer';
    this.root.dataset.testid = 'hud';
    this.root.hidden = true;
    this.root.setAttribute('aria-label', '游戏状态');
    this.root.innerHTML = `
      <div class="ui-hud-danger" aria-hidden="true"></div>
      <div class="ui-hud-vignette" aria-hidden="true"></div>
      <div class="ui-hud-top">
        <div class="ui-hud-left">
          <div class="ui-hud-identity">
            <div class="ui-hud-portrait" data-hud-portrait aria-hidden="true"></div>
            <div class="ui-hud-vitals">
              <div class="ui-hud-kicker"><span data-hud-chapter>第一章 · 围栏之外</span><em>NIGHTFALL</em></div>
              <div class="ui-hud-name-row">
                <span class="ui-hud-name" data-hud-name>—</span>
                <span class="ui-hud-role" data-hud-role></span>
              </div>
              <div class="ui-hud-hp-row">
                <span class="ui-hud-hp-icon" aria-hidden="true">${icon('heart', 14)}</span>
                <div class="ui-hud-hp-track" role="progressbar" aria-label="生命值" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100" data-hud-hp-track>
                  <div class="ui-hud-hp-fill" data-hud-hp-fill></div>
                  <div class="ui-hud-hp-shine" aria-hidden="true"></div>
                  <div class="ui-hud-hp-ticks" aria-hidden="true"></div>
                </div>
                <span class="ui-hud-hp-num"><b data-hud-hp>100</b><i>/</i><span data-hud-hp-max>100</span></span>
              </div>
              <div class="ui-hud-chips">
                <span class="ui-hud-chip ui-hud-skill" data-hud-skill>
                  <span class="ui-hud-chip-ico" aria-hidden="true">${icon('spark', 11)}</span>
                  <span class="ui-hud-chip-label">技能</span>
                  <b data-hud-skill-name>—</b>
                  <em data-hud-skill-state>就绪</em>
                </span>
                <span class="ui-hud-chip ui-hud-dodge" data-hud-dodge>
                  <span class="ui-hud-chip-ico" aria-hidden="true">${icon('dash', 11)}</span>
                  <span class="ui-hud-chip-label">闪避</span>
                  <em data-hud-dodge-state>就绪</em>
                </span>
              </div>
            </div>
          </div>
          <div class="ui-hud-status">
            <span class="ui-hud-state ui-hud-stealth" data-hud-stealth hidden>
              ${icon('leaf', 12)}<span>隐蔽中</span><em>HIDDEN</em>
            </span>
            <span class="ui-hud-state ui-hud-hunted" data-hud-hunted hidden>
              ${icon('flame', 12)}<span>被追猎</span><em>HUNTED</em>
            </span>
          </div>
        </div>

        <div class="ui-hud-center">
          <div class="ui-hud-objective">
            <div class="ui-hud-obj-kicker"><span class="ui-kicker-dot" aria-hidden="true"></span><span>当前目标</span><em>OBJECTIVE</em></div>
            <div class="ui-hud-obj-text" data-testid="objective-text" data-hud-objective>—</div>
            <div class="ui-hud-obj-detail" data-hud-objective-detail hidden></div>
            <div class="ui-hud-personal" data-hud-personal hidden>
              <span class="ui-hud-personal-mark" aria-hidden="true" data-hud-personal-mark>◆</span>
              <span class="ui-hud-personal-body">
                <b data-hud-personal-title></b>
                <span data-hud-personal-hint></span>
              </span>
              <span class="ui-hud-personal-state" data-hud-personal-state>支线</span>
            </div>
          </div>
        </div>

        <div class="ui-hud-right">
          <div class="ui-hud-waypoint" data-hud-waypoint hidden>
            <div class="ui-hud-compass">
              <span class="ui-hud-compass-ring" aria-hidden="true"></span>
              <span class="ui-hud-compass-arrow" data-testid="waypoint-arrow" data-hud-arrow aria-hidden="true">${icon('compass', 22)}</span>
            </div>
            <span class="ui-hud-waypoint-dist" data-hud-distance>0m</span>
          </div>
          <div class="ui-hud-archive" title="已收集的园区档案">
            <span class="ui-hud-archive-ico" aria-hidden="true">${icon('tape', 16)}</span>
            <span class="ui-hud-archive-label">档案</span>
            <span class="ui-hud-archive-num"><b data-hud-archive>0</b><i>/</i><span data-hud-archive-total>9</span></span>
          </div>
          <button type="button" class="ui-hud-pause" data-testid="pause-button" aria-label="暂停游戏">
            ${icon('pause', 18)}
          </button>
        </div>
      </div>

      <div class="ui-hud-interact" data-testid="interact-prompt" hidden>
        <span class="ui-hud-key" aria-hidden="true">E</span>
        <span class="ui-hud-interact-text" data-hud-interact-text></span>
      </div>

      <div class="ui-hud-radio" data-testid="radio-subtitle" hidden aria-live="polite">
        <div class="ui-hud-radio-head">
          <span class="ui-hud-radio-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
          <span class="ui-hud-radio-speaker" data-hud-radio-speaker></span>
          <em>RADIO</em>
        </div>
        <div class="ui-hud-radio-text" data-hud-radio-text></div>
      </div>
    `;

    this.portraitEl = qs(this.root, '[data-hud-portrait]');
    this.chapterEl = qs(this.root, '[data-hud-chapter]');
    this.nameEl = qs(this.root, '[data-hud-name]');
    this.roleEl = qs(this.root, '[data-hud-role]');
    this.hpTrackEl = qs(this.root, '[data-hud-hp-track]');
    this.hpFillEl = qs(this.root, '[data-hud-hp-fill]');
    this.hpNumEl = qs(this.root, '[data-hud-hp]');
    this.hpMaxEl = qs(this.root, '[data-hud-hp-max]');
    this.skillChipEl = qs(this.root, '[data-hud-skill]');
    this.skillNameEl = qs(this.root, '[data-hud-skill-name]');
    this.skillStateEl = qs(this.root, '[data-hud-skill-state]');
    this.dodgeChipEl = qs(this.root, '[data-hud-dodge]');
    this.dodgeStateEl = qs(this.root, '[data-hud-dodge-state]');
    this.stealthEl = qs(this.root, '[data-hud-stealth]');
    this.huntedEl = qs(this.root, '[data-hud-hunted]');
    this.objectiveEl = qs(this.root, '[data-hud-objective]');
    this.objectiveDetailEl = qs(this.root, '[data-hud-objective-detail]');
    this.personalEl = qs(this.root, '[data-hud-personal]');
    this.personalMarkEl = qs(this.root, '[data-hud-personal-mark]');
    this.personalTitleEl = qs(this.root, '[data-hud-personal-title]');
    this.personalHintEl = qs(this.root, '[data-hud-personal-hint]');
    this.personalStateEl = qs(this.root, '[data-hud-personal-state]');
    this.waypointEl = qs(this.root, '[data-hud-waypoint]');
    this.arrowEl = qs(this.root, '[data-hud-arrow]');
    this.distanceEl = qs(this.root, '[data-hud-distance]');
    this.archiveEl = qs(this.root, '[data-hud-archive]');
    this.archiveTotalEl = qs(this.root, '[data-hud-archive-total]');
    this.pauseBtn = qs<HTMLButtonElement>(this.root, '[data-testid="pause-button"]');
    this.interactEl = qs(this.root, '[data-testid="interact-prompt"]');
    this.interactTextEl = qs(this.root, '[data-hud-interact-text]');
    this.radioEl = qs(this.root, '[data-testid="radio-subtitle"]');
    this.radioSpeakerEl = qs(this.root, '[data-hud-radio-speaker]');
    this.radioTextEl = qs(this.root, '[data-hud-radio-text]');

    this.pauseBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.env.requestPause();
    });
    this.pauseBtn.addEventListener('pointerdown', (event) => {
      // Avoid the button keeping focus / synthesising a game-input key press.
      event.stopPropagation();
    });

    stage.appendChild(this.root);
  }

  isShown(): boolean {
    return this.shown;
  }

  /** Initial paint for a new game state; bypasses caches. */
  show(hud: HudState): void {
    this.shown = true;
    this.root.hidden = false;
    this.resetCaches();
    this.apply(hud);
  }

  hide(): void {
    this.shown = false;
    this.root.hidden = true;
    window.clearTimeout(this.hitTimer);
    this.root.classList.remove('is-hit');
  }

  private resetCaches(): void {
    this.lastCharacter = null;
    this.lastChapter = null;
    this.lastChapterTitle = '';
    this.lastSkillName = '';
    this.lastHpShown = -1;
    this.lastMaxHp = -1;
    this.lastHpRatio = -1;
    this.lastSkillTenths = -2;
    this.lastDodgeTenths = -2;
    this.lastObjective = '\u0000';
    this.lastObjectiveDetail = '\u0000';
    this.lastPersonalTitle = '\u0000';
    this.lastPersonalHint = '\u0000';
    this.lastPersonalDone = null;
    this.lastPersonalVisible = null;
    this.lastWaypointKey = '\u0000';
    this.lastInteract = '\u0000';
    this.lastHidden = null;
    this.lastDangerQ = -1;
    this.lastRadioKey = NO_RADIO;
    this.lastArchiveCount = -1;
    this.lastArchiveTotal = -1;
    this.lastMuted = null;
  }

  /** Hot path: called every frame. */
  update(hud: HudState): void {
    if (!this.shown) return;
    this.apply(hud);
  }

  private apply(hud: HudState): void {
    /* identity */
    if (hud.character !== this.lastCharacter) {
      this.lastCharacter = hud.character;
      const copy = CHARACTER_COPY[hud.character];
      this.portraitEl.innerHTML = portraitMarkup(SCREEN_ART.portraits[hud.character]);
      setText(this.nameEl, copy?.name ?? hud.character);
      setText(this.roleEl, copy?.role ?? '');
    }
    const chapterTitle = hud.chapterTitle || CHAPTER_COPY[hud.chapter]?.title || '';
    if (hud.chapter !== this.lastChapter || chapterTitle !== this.lastChapterTitle) {
      this.lastChapter = hud.chapter;
      this.lastChapterTitle = chapterTitle;
      setText(this.chapterEl, chapterTitle ? `${chapterCn(hud.chapter)} · ${chapterTitle}` : chapterCn(hud.chapter));
    }
    if (hud.skillName !== this.lastSkillName) {
      this.lastSkillName = hud.skillName;
      setText(this.skillNameEl, hud.skillName || '技能');
    }

    /* health */
    const maxHp = Math.max(1, Math.round(Number(hud.maxHp) || 100));
    const hp = clamp(Number(hud.hp) || 0, 0, maxHp);
    const hpShown = Math.round(hp);
    const ratio = Math.round((hp / maxHp) * 1000) / 1000;
    if (hpShown !== this.lastHpShown || maxHp !== this.lastMaxHp || ratio !== this.lastHpRatio) {
      const decreased = this.lastHpShown >= 0 && hpShown < this.lastHpShown;
      this.lastHpShown = hpShown;
      this.lastMaxHp = maxHp;
      this.lastHpRatio = ratio;
      this.hpFillEl.style.transform = `scaleX(${ratio})`;
      setText(this.hpNumEl, String(hpShown));
      setText(this.hpMaxEl, String(maxHp));
      this.hpTrackEl.setAttribute('aria-valuemax', String(maxHp));
      this.hpTrackEl.setAttribute('aria-valuenow', String(hpShown));
      this.root.classList.toggle('is-low-hp', ratio <= 0.32);
      this.root.classList.toggle('is-critical-hp', ratio <= 0.16);
      if (decreased) this.flashHit();
    }

    /* skill cooldown */
    const skillMax = Math.max(0.01, Number(hud.skillMaxCooldown) || 1);
    const skillCd = Math.max(0, Number(hud.skillCooldown) || 0);
    const skillCooling = skillCd > 0.02;
    const skillTenths = skillCooling ? Math.ceil(skillCd * 10) : 0;
    if (skillTenths !== this.lastSkillTenths) {
      this.lastSkillTenths = skillTenths;
      this.skillChipEl.classList.toggle('is-cooling', skillCooling);
      this.skillChipEl.classList.toggle('is-ready', !skillCooling);
      this.skillChipEl.style.setProperty('--cd-ratio', skillCooling ? String(clamp(skillCd / skillMax, 0, 1)) : '0');
      setText(this.skillStateEl, skillCooling ? `冷却 ${(skillTenths / 10).toFixed(1)}s` : '就绪');
    }

    /* dodge cooldown */
    const dodgeCd = Math.max(0, Number(hud.dodgeCooldown) || 0);
    const dodgeCooling = dodgeCd > 0.02;
    const dodgeTenths = dodgeCooling ? Math.ceil(dodgeCd * 10) : 0;
    if (dodgeTenths !== this.lastDodgeTenths) {
      this.lastDodgeTenths = dodgeTenths;
      this.dodgeChipEl.classList.toggle('is-cooling', dodgeCooling);
      this.dodgeChipEl.classList.toggle('is-ready', !dodgeCooling);
      setText(this.dodgeStateEl, dodgeCooling ? `恢复 ${(dodgeTenths / 10).toFixed(1)}s` : '就绪');
    }

    /* objective */
    const objective = String(hud.objective ?? '');
    if (objective !== this.lastObjective) {
      this.lastObjective = objective;
      setText(this.objectiveEl, objective || '—');
    }
    const detail = String(hud.objectiveDetail ?? '');
    if (detail !== this.lastObjectiveDetail) {
      this.lastObjectiveDetail = detail;
      if (detail) {
        setText(this.objectiveDetailEl, detail);
        setHidden(this.objectiveDetailEl, false);
      } else {
        setHidden(this.objectiveDetailEl, true);
      }
    }

    /* personal thread */
    const pTitle = String(hud.personalTitle ?? '');
    const pHint = String(hud.personalHint ?? '');
    const pDone = !!hud.personalDone;
    const pVisible = !!(pTitle || pHint);
    if (
      pTitle !== this.lastPersonalTitle ||
      pHint !== this.lastPersonalHint ||
      pDone !== this.lastPersonalDone ||
      pVisible !== this.lastPersonalVisible
    ) {
      const showChanged = pVisible !== (this.lastPersonalVisible ?? false);
      this.lastPersonalTitle = pTitle;
      this.lastPersonalHint = pHint;
      this.lastPersonalDone = pDone;
      this.lastPersonalVisible = pVisible;
      this.personalEl.classList.toggle('is-done', pDone);
      this.personalEl.classList.toggle('is-visible', pVisible);
      setText(this.personalTitleEl, pTitle);
      setText(this.personalHintEl, pHint);
      setText(this.personalStateEl, pDone ? '已完成' : '支线');
      this.personalMarkEl.innerHTML = pDone ? icon('check', 11) : '◆';
      setHidden(this.personalEl, !pVisible);
      setHidden(this.personalHintEl, !pHint);
      if (showChanged && pVisible) {
        this.personalEl.classList.remove('is-pulse');
        void this.personalEl.offsetWidth;
        this.personalEl.classList.add('is-pulse');
      }
    }

    /* waypoint */
    const wp = hud.waypoint;
    if (!wp) {
      if (this.lastWaypointKey !== NO_RADIO) {
        this.lastWaypointKey = NO_RADIO;
        setHidden(this.waypointEl, true);
        this.waypointEl.classList.remove('is-offscreen');
      }
    } else {
      const angle = Number.isFinite(wp.angle) ? wp.angle : 0;
      const angleQ = Math.round(angle * 100) / 100;
      const off = !!wp.offscreen;
      const dist = Math.max(0, Number(wp.distance) || 0);
      const distQ = dist >= 100 ? Math.round(dist / 5) * 5 : Math.round(dist);
      const key = `${angleQ}|${off ? 1 : 0}|${distQ}`;
      if (key !== this.lastWaypointKey) {
        const wasHidden = this.lastWaypointKey === NO_RADIO;
        this.lastWaypointKey = key;
        const deg = (angleQ * 180) / Math.PI;
        this.arrowEl.style.transform = `rotate(${deg.toFixed(1)}deg)`;
        this.waypointEl.classList.toggle('is-offscreen', off);
        this.waypointEl.dataset.offscreen = off ? 'true' : 'false';
        this.arrowEl.dataset.angle = deg.toFixed(1);
        setText(this.distanceEl, `${distQ}m`);
        if (wasHidden) {
          setHidden(this.waypointEl, false);
          this.waypointEl.classList.remove('is-enter');
          void this.waypointEl.offsetWidth;
          this.waypointEl.classList.add('is-enter');
        }
      }
    }

    /* interact prompt */
    const prompt = hud.interactPrompt ? String(hud.interactPrompt) : '';
    if (prompt !== this.lastInteract) {
      const wasHidden = this.lastInteract === '\u0000' || this.interactEl.hidden;
      this.lastInteract = prompt || '\u0000';
      if (prompt) {
        setText(this.interactTextEl, prompt);
        setHidden(this.interactEl, false);
        if (wasHidden) {
          this.interactEl.classList.remove('is-enter');
          void this.interactEl.offsetWidth;
          this.interactEl.classList.add('is-enter');
        }
      } else {
        setHidden(this.interactEl, true);
      }
    }

    /* stealth + danger */
    const hidden = !!hud.hidden;
    if (hidden !== this.lastHidden) {
      this.lastHidden = hidden;
      setHidden(this.stealthEl, !hidden);
      this.root.dataset.stealth = hidden ? 'true' : 'false';
    }
    const danger = clamp(Number(hud.danger) || 0, 0, 1);
    const dangerQ = Math.round(danger * 20) / 20;
    if (dangerQ !== this.lastDangerQ) {
      this.lastDangerQ = dangerQ;
      this.root.style.setProperty('--danger', dangerQ.toFixed(2));
      this.root.dataset.danger = dangerQ.toFixed(2);
      this.root.classList.toggle('is-danger', dangerQ >= 0.3);
      this.root.classList.toggle('is-danger-high', dangerQ >= 0.65);
      setHidden(this.huntedEl, dangerQ < 0.3);
    }

    /* radio subtitle */
    const radio = hud.radio;
    if (!radio) {
      if (this.lastRadioKey !== NO_RADIO) {
        this.lastRadioKey = NO_RADIO;
        setHidden(this.radioEl, true);
        this.radioEl.classList.remove('is-enter');
      }
    } else {
      const key = `${radio.speaker}\u0001${radio.text}`;
      if (key !== this.lastRadioKey) {
        this.lastRadioKey = key;
        setText(this.radioSpeakerEl, radio.speaker || '无线电');
        setText(this.radioTextEl, radio.text || '');
        setHidden(this.radioEl, false);
        this.radioEl.classList.remove('is-enter');
        void this.radioEl.offsetWidth;
        this.radioEl.classList.add('is-enter');
      }
    }

    /* archives */
    const count = Math.max(0, Math.round(Number(hud.archiveCount) || 0));
    const total = Math.max(0, Math.round(Number(hud.archiveTotal) || 9));
    if (count !== this.lastArchiveCount) {
      this.lastArchiveCount = count;
      setText(this.archiveEl, String(count));
    }
    if (total !== this.lastArchiveTotal) {
      this.lastArchiveTotal = total;
      setText(this.archiveTotalEl, String(total));
    }

    /* muted flag (data only) */
    if (typeof hud.muted === 'boolean' && hud.muted !== this.lastMuted) {
      this.lastMuted = hud.muted;
      this.root.dataset.muted = hud.muted ? 'true' : 'false';
    }
  }

  private flashHit(): void {
    window.clearTimeout(this.hitTimer);
    this.root.classList.remove('is-hit');
    void this.root.offsetWidth;
    this.root.classList.add('is-hit');
    this.hitTimer = window.setTimeout(() => {
      this.root.classList.remove('is-hit');
    }, 360);
  }

  destroy(): void {
    window.clearTimeout(this.hitTimer);
    this.root.remove();
  }
}
