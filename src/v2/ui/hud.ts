/**
 * v2.0 in-game HUD + touch controls.
 * - Built once; hot-path `update(model)` only touches changed nodes (no DOM rebuild).
 * - Transparent to pointer events except buttons/sticks, so mouse aim/fire reaches the canvas.
 */
import type { HudMarker, HudModel, HudWeapon, TouchAction } from './contract';
import {
  CHARACTER_BY_ID, clamp, DIFFICULTY_SHORT, esc, iconHtml, PHASE_INFO, portraitHtml, refreshIcons,
} from './dom';
import type { ScreenHost } from './host';

type MarkerKind = HudMarker['kind'];

const MARKER_META: Record<MarkerKind, { label: string; glyph: string; cls: string }> = {
  objective: { label: '目标', glyph: '◆', cls: 'objective' },
  safehouse: { label: '安全屋', glyph: '⌂', cls: 'safehouse' },
  quest: { label: '委托', glyph: '✦', cls: 'quest' },
  cache: { label: '补给', glyph: '▣', cls: 'cache' },
  nest: { label: '巢穴', glyph: '◉', cls: 'nest' },
  npc: { label: '幸存者', glyph: '☗', cls: 'npc' },
  trex: { label: '霸王龙', glyph: '☠', cls: 'trex' },
  exit: { label: '出口', glyph: '↗', cls: 'exit' },
};

const TOUCH_BUTTONS: Array<{ action: TouchAction | 'sprint'; label: string; sub: string; icon: string; testid: string; cls?: string }> = [
  { action: 'interact', label: '交互', sub: 'E', icon: 'ui:objective', testid: 'touch-interact', cls: 'is-primary' },
  { action: 'fire', label: '开火', sub: 'FIRE', icon: 'weapon:pistol', testid: 'touch-fire', cls: 'is-fire' },
  { action: 'dodge', label: '闪避', sub: 'SPACE', icon: 'ui:stamina', testid: 'touch-dodge' },
  { action: 'reload', label: '换弹', sub: 'R', icon: 'ammo:pistol', testid: 'touch-reload' },
  { action: 'skill', label: '技能', sub: 'X', icon: 'skill:grant', testid: 'touch-skill', cls: 'is-skill' },
  { action: 'switch', label: '切枪', sub: 'Q', icon: 'weapon:pistol', testid: 'touch-switch' },
  { action: 'flashlight', label: '手电', sub: 'F', icon: 'ui:flashlight', testid: 'touch-flashlight' },
  { action: 'medkit', label: '医疗', sub: 'H', icon: 'item:medkit', testid: 'touch-medkit' },
  { action: 'sprint', label: '冲刺', sub: 'HOLD', icon: 'ui:stamina', testid: 'touch-sprint', cls: 'is-sprint' },
];

export class HudView {
  readonly el: HTMLElement;
  private readonly touch: TouchControls;
  private readonly refs: Record<string, HTMLElement> = {};
  private cache: Record<string, string | number | boolean | null> = {};
  private markerSig = '';
  private slotsSig = '';
  private syrSig = '';
  private lastModel: HudModel | null = null;

  constructor(private readonly host: ScreenHost, private readonly onPause: () => void) {
    this.el = document.createElement('div');
    this.el.className = 'v2-hud';
    this.el.dataset.testid = 'hud';
    this.el.hidden = true;
    this.el.innerHTML = this.markup();
    this.el.querySelectorAll<HTMLElement>('[data-ref]').forEach((node) => {
      if (node.dataset.ref) this.refs[node.dataset.ref] = node;
    });
    this.touch = new TouchControls(host, onPause, this.el.querySelector<HTMLElement>('.v2-touch')!);
    this.bind();
  }

  private img(): ScreenHost['images'] {
    return this.host.images;
  }

  private markup(): string {
    const img = this.img();
    const touchBtns = TOUCH_BUTTONS.map(
      (b) => `
        <button type="button" class="v2-tbtn ${b.cls ?? ''}" data-touch="${b.action}" data-testid="${b.testid}" aria-label="${esc(b.label)}">
          <span class="v2-tbtn-ico" data-tbtn-ico="${b.action}">${iconHtml(img, b.icon, 20)}</span>
          <span class="v2-tbtn-label">${esc(b.label)}</span>
          <span class="v2-tbtn-badge" data-tbtn-badge="${b.action}"></span>
        </button>`,
    ).join('');
    return `
      <div class="v2-hud-fx">
        <div class="v2-hud-hurt" data-ref="hurt" data-testid="hud-hurt" aria-hidden="true"></div>
        <div class="v2-hud-dangerfx" data-ref="dangerfx" aria-hidden="true"></div>
        <div class="v2-hud-vignette" aria-hidden="true"></div>
      </div>

      <div class="v2-hud-tl">
        <div class="v2-hud-id">
          <span class="v2-hud-portrait" data-ref="portrait"></span>
          <div class="v2-hud-idtext">
            <div class="v2-hud-name" data-ref="charName" data-testid="hud-character">—</div>
            <div class="v2-hud-sub"><span data-ref="region" data-testid="hud-region">—</span><span class="v2-dot">·</span><span class="v2-difftag" data-ref="difftag">生存</span></div>
          </div>
        </div>
        <div class="v2-hud-clock">
          <span class="v2-hud-clock-ico" data-ref="phaseIco"></span>
          <div><b data-ref="clock" data-testid="hud-clock">--:--</b><em data-ref="phase" data-testid="hud-phase">白昼</em></div>
        </div>
        <div class="v2-hud-obj" data-ref="obj" data-testid="hud-objective">
          <div class="v2-hud-obj-head">
            <span class="v2-obj-k"><span class="v2-obj-pip"></span>当前目标</span>
            <span class="v2-obj-idx" data-ref="objIdx">01 / 04</span>
          </div>
          <div class="v2-hud-obj-title" data-ref="objTitle">—</div>
          <div class="v2-hud-obj-detail" data-ref="objDetail">—</div>
          <div class="v2-hud-obj-dist"><span data-ref="objDist">—</span></div>
        </div>
        <div class="v2-hud-quest" data-ref="quest" hidden>
          <span class="v2-hud-quest-k">${iconHtml(img, 'ui:quest', 12)}<span>追踪委托</span></span>
          <b data-ref="questTitle">—</b>
          <span class="v2-hud-quest-step" data-ref="questStep">—</span>
          <span class="v2-hud-quest-dist" data-ref="questDist"></span>
        </div>
      </div>

      <div class="v2-hud-tc">
        <div class="v2-compass" data-testid="hud-compass">
          <div class="v2-compass-strip">
            <div class="v2-compass-ticks" aria-hidden="true">
              <span style="left:0%">W</span><span class="is-n" style="left:50%">N</span><span style="left:100%">E</span>
            </div>
            <div class="v2-compass-marks" data-ref="marks"></div>
            <div class="v2-compass-needle" aria-hidden="true"></div>
          </div>
          <div class="v2-compass-foot"><span data-ref="locLabel">努布拉岛</span><span class="v2-compass-sep">·</span><span data-ref="markerCount"></span></div>
        </div>
        <div class="v2-hud-danger" data-ref="danger" data-testid="hud-danger" hidden>
          <span class="v2-danger-arrow" data-ref="dangerArrow">▲</span>
          <div class="v2-danger-text"><b data-ref="dangerLabel">被追猎</b><span>保持移动 · 利用掩体与诱饵</span></div>
          <div class="v2-danger-bar"><i data-ref="dangerFill"></i></div>
        </div>
        <div class="v2-boss" data-ref="boss" data-testid="hud-boss" hidden>
          <div class="v2-boss-head">
            <span class="v2-boss-ico">${iconHtml(img, 'ui:boss', 16)}</span>
            <b data-ref="bossName">霸王龙</b>
            <span class="v2-boss-tag" data-ref="bossTag">追猎中</span>
            <span class="v2-boss-hp" data-ref="bossHp">0 / 0</span>
          </div>
          <div class="v2-boss-bar"><i data-ref="bossFill"></i><span class="v2-boss-ticks" aria-hidden="true"></span></div>
          <div class="v2-boss-note">瞄准头部与心脏 · 重武器与环境陷阱更有效</div>
        </div>
        <div class="v2-event" data-ref="event" data-testid="hud-event" hidden>
          <span class="v2-event-ico" data-ref="eventIco"></span>
          <div><b data-ref="eventTitle">—</b><span data-ref="eventDetail"></span></div>
        </div>
      </div>

      <div class="v2-hud-tr">
        <div class="v2-hud-badges">
          <span class="v2-hud-badge is-stealth" data-ref="hiddenBadge" hidden>${iconHtml(img, 'ui:night', 12)}<span>潜行中</span></span>
          <span class="v2-hud-badge is-safe" data-ref="safeBadge" hidden>${iconHtml(img, 'ui:save', 12)}<span data-ref="safeText">安全屋</span></span>
        </div>
        <button type="button" class="v2-hud-pause" data-ref="pauseBtn" data-testid="hud-pause" aria-label="暂停游戏" title="暂停 (Esc / P)">
          <span class="v2-hud-pause-ico" aria-hidden="true"><i></i><i></i></span>
          <span class="v2-hud-pause-label">暂停</span>
          <span class="v2-hud-pause-key">ESC</span>
        </button>
      </div>

      <div class="v2-hud-bl">
        <div class="v2-vitals">
          <div class="v2-hp-row">
            <span class="v2-vital-ico is-hp">${iconHtml(img, 'ui:hp', 16)}</span>
            <div class="v2-hp-main">
              <div class="v2-hp-head"><span class="v2-vital-k">生命</span><span class="v2-hp-num"><b data-ref="hpNum" data-testid="hud-hp-text">100</b><em>/ 100</em></span></div>
              <div class="v2-bar v2-hp-bar" data-testid="hud-hp"><i data-ref="hpFill"></i><span class="v2-bar-ticks" aria-hidden="true"></span></div>
            </div>
          </div>
          <div class="v2-stamina-row">
            <span class="v2-vital-ico is-sta">${iconHtml(img, 'ui:stamina', 13)}</span>
            <div class="v2-stamina-main">
              <div class="v2-bar v2-sta-bar" data-testid="hud-stamina"><i data-ref="staFill"></i></div>
              <span class="v2-vital-k v2-sta-k">体力</span>
            </div>
          </div>
          <div class="v2-syr-row" data-testid="hud-syringes">
            <span class="v2-vital-ico is-syr">${iconHtml(img, 'ui:syringe', 14)}</span>
            <div class="v2-syr-main">
              <span class="v2-vital-k">应急针</span>
              <span class="v2-syr-pips" data-ref="syrPips"></span>
              <span class="v2-syr-num" data-ref="syrNum">2 / 2</span>
            </div>
          </div>
        </div>
        <div class="v2-gear">
          <div class="v2-gear-items">
            <span class="v2-gear-chip" title="医疗包 (H)">${iconHtml(img, 'item:medkit', 15)}<b data-ref="medkits">0</b><em>医疗包</em></span>
            <span class="v2-gear-chip" title="电池">${iconHtml(img, 'item:battery', 15)}<b data-ref="batteries">0</b><em>电池</em></span>
            <span class="v2-gear-chip" title="诱饵">${iconHtml(img, 'item:decoy', 15)}<b data-ref="decoys">0</b><em>诱饵</em></span>
            <span class="v2-gear-chip" title="捕兽夹">${iconHtml(img, 'item:trap', 15)}<b data-ref="traps">0</b><em>陷阱</em></span>
          </div>
          <div class="v2-gear-sub">
            <span class="v2-flash-chip" data-ref="flashChip" data-testid="hud-flashlight">
              ${iconHtml(img, 'ui:flashlight', 14)}<span>手电</span><b data-ref="flashState">关</b>
              <span class="v2-flash-bar"><i data-ref="flashFill"></i></span><em data-ref="flashPct">0%</em>
            </span>
            <span class="v2-skill-chip" data-ref="skillChip" data-testid="hud-skill">
              <span class="v2-skill-ico" data-ref="skillIco"></span>
              <span class="v2-skill-text"><b data-ref="skillName">技能</b><em data-ref="skillState">就绪</em></span>
              <span class="v2-skill-cd"><i data-ref="skillFill"></i></span>
            </span>
          </div>
        </div>
      </div>

      <div class="v2-hud-br">
        <div class="v2-weapon" data-ref="weaponBox" data-testid="hud-weapon">
          <div class="v2-weapon-main">
            <span class="v2-weapon-ico" data-ref="weaponIco"></span>
            <div class="v2-weapon-info">
              <div class="v2-weapon-k"><span data-ref="weaponSlot">主武器 I</span><em data-ref="weaponEn"></em></div>
              <div class="v2-weapon-name" data-ref="weaponName">—</div>
              <div class="v2-ammo" data-testid="hud-ammo">
                <b data-ref="ammoMag">0</b><span class="v2-ammo-sep">/</span><span data-ref="ammoReserve">0</span>
                <em data-ref="ammoLabel">弹匣 / 备弹</em>
              </div>
              <div class="v2-reload" data-ref="reload" hidden><span>换弹中</span><i></i></div>
            </div>
          </div>
          <div class="v2-slots" data-ref="slots"></div>
          <div class="v2-weapon-hint"><span class="v2-key">Q</span> 切枪 <span class="v2-key">R</span> 换弹 <span class="v2-key">1</span><span class="v2-key">2</span><span class="v2-key">3</span></div>
        </div>
      </div>

      <div class="v2-hud-bc">
        <div class="v2-prompt" data-ref="prompt" data-testid="hud-prompt" hidden>
          <span class="v2-prompt-key" data-ref="promptKey">E</span>
          <span class="v2-prompt-text" data-ref="promptText">交互</span>
        </div>
        <div class="v2-radio" data-ref="radio" data-testid="hud-radio" hidden>
          <div class="v2-radio-head"><span class="v2-radio-ico">${iconHtml(img, 'ui:radio', 13)}</span><span class="v2-radio-k">园区频道</span><b data-ref="radioSpeaker">—</b></div>
          <p class="v2-radio-text" data-ref="radioText">—</p>
        </div>
        <div class="v2-hud-hint" data-ref="hint" hidden></div>
      </div>

      <div class="v2-crosshair" data-ref="crosshair" hidden aria-hidden="true"><i></i><i></i><i></i><i></i></div>

      <div class="v2-touch" data-ref="touch" data-testid="touch-controls" hidden>
        <div class="v2-touch-top">
          <button type="button" class="v2-tbtn v2-tbtn-pause" data-touch="pause" data-testid="touch-pause" aria-label="暂停">
            <span class="v2-tbtn-ico">${iconHtml(img, 'ui:map', 20)}</span><span class="v2-tbtn-label">暂停</span>
          </button>
        </div>
        <div class="v2-touch-left">
          <div class="v2-stick" data-stick="move" data-testid="touch-stick-move" aria-label="移动摇杆">
            <div class="v2-stick-ring" aria-hidden="true"></div>
            <div class="v2-stick-knob" data-knob><span>${iconHtml(img, 'ui:map', 18)}</span></div>
            <span class="v2-stick-label">移动</span>
          </div>
        </div>
        <div class="v2-touch-right">
          <div class="v2-touch-actions">${touchBtns}</div>
          <div class="v2-stick v2-stick-aim" data-stick="aim" data-testid="touch-stick-aim" aria-label="瞄准并开火摇杆">
            <div class="v2-stick-ring" aria-hidden="true"></div>
            <div class="v2-stick-knob" data-knob><span>${iconHtml(img, 'ui:objective', 18)}</span></div>
            <span class="v2-stick-label">瞄准 / 开火</span>
          </div>
        </div>
      </div>`;
  }

  private bind(): void {
    const pauseBtn = this.refs.pauseBtn;
    pauseBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onPause();
    });
  }

  /** Refresh image-dependent nodes after `setImages`. */
  refreshImages(): void {
    const img = this.img();
    refreshIcons(this.el, img);
    this.touch.refreshImages();
    if (this.lastModel) {
      this.renderPortrait(this.lastModel);
      this.refreshSkillIcon(this.lastModel);
      this.refreshWeaponIcon(this.lastModel);
    }
  }

  show(): void {
    this.el.hidden = false;
  }

  hide(): void {
    this.el.hidden = true;
    this.touch.releaseAll();
  }

  dispose(): void {
    this.touch.dispose();
  }

  private setText(key: string, value: string): void {
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    const el = this.refs[key];
    if (el) el.textContent = value;
  }

  private setHidden(key: string, hidden: boolean): void {
    const k = `h:${key}`;
    if (this.cache[k] === hidden) return;
    this.cache[k] = hidden;
    const el = this.refs[key];
    if (el) {
      el.hidden = hidden;
      el.setAttribute('aria-hidden', hidden ? 'true' : 'false');
    }
  }

  private setClass(key: string, cls: string, on: boolean): void {
    const k = `c:${key}:${cls}`;
    if (this.cache[k] === on) return;
    this.cache[k] = on;
    this.refs[key]?.classList.toggle(cls, on);
  }

  private setStyle(key: string, prop: string, value: string): void {
    const k = `s:${key}:${prop}`;
    if (this.cache[k] === value) return;
    this.cache[k] = value;
    this.refs[key]?.style.setProperty(prop, value);
  }

  private renderPortrait(m: HudModel): void {
    const key = `portrait:${m.character}`;
    const sig = `${m.character}:${this.host.images[key] ? 'img' : 'fb'}`;
    if (this.cache.portraitSig === sig) return;
    this.cache.portraitSig = sig;
    const info = CHARACTER_BY_ID[m.character];
    if (this.refs.portrait) this.refs.portrait.innerHTML = portraitHtml(this.host.images[key], info?.name ?? m.character, 'v2-hud-portrait-img', info?.name ?? m.character);
  }

  private refreshSkillIcon(m: HudModel): void {
    const sig = `skill:${m.character}:${this.host.images[`icon:skill:${m.character}`] ? 'img' : 'fb'}`;
    if (this.cache.skillIcoSig === sig) return;
    this.cache.skillIcoSig = sig;
    if (this.refs.skillIco) this.refs.skillIco.innerHTML = iconHtml(this.img(), `skill:${m.character}`, 20);
  }

  private refreshWeaponIcon(m: HudModel): void {
    const sig = `${m.weapon.icon}:${this.host.images[`icon:${m.weapon.icon}`] ? 'img' : 'fb'}`;
    if (this.cache.weaponIcoSig === sig) return;
    this.cache.weaponIcoSig = sig;
    if (this.refs.weaponIco) this.refs.weaponIco.innerHTML = iconHtml(this.img(), m.weapon.icon, 38);
  }

  /** Hot path: called at most ~15Hz and on events. */
  update(m: HudModel): void {
    this.lastModel = m;
    const img = this.img();
    const info = CHARACTER_BY_ID[m.character] ?? { name: m.character, en: '', role: '' };
    this.renderPortrait(m);
    this.refreshSkillIcon(m);
    this.refreshWeaponIcon(m);
    this.setHidden('touch', !m.touch);
    this.touch.setVisible(m.touch);

    /* identity + time */
    this.setText('charName', info.name);
    this.setText('region', m.regionTitle);
    this.setText('difftag', DIFFICULTY_SHORT[m.difficulty] ?? m.difficulty);
    this.setClass('difftag', 'is-hard', m.difficulty === 'hardcore');
    const pInfo = PHASE_INFO[m.time.phase] ?? PHASE_INFO.day;
    this.setText('clock', m.time.clock);
    this.setText('phase', m.time.label || pInfo.label);
    const phaseSig = `${m.time.phase}:${img[`icon:${pInfo.icon}`] ? 'i' : 'f'}`;
    if (this.cache.phaseSig !== phaseSig) {
      this.cache.phaseSig = phaseSig;
      if (this.refs.phaseIco) this.refs.phaseIco.innerHTML = iconHtml(img, pInfo.icon, 18);
    }
    this.setClass('phase', 'is-night', m.time.phase === 'night' || m.time.phase === 'predawn');

    /* objective + tracked quest */
    if (m.objective) {
      this.setHidden('obj', false);
      this.setText('objIdx', `${String(m.objective.index).padStart(2, '0')} / ${String(m.objective.total).padStart(2, '0')}`);
      this.setText('objTitle', m.objective.title);
      this.setText('objDetail', m.objective.detail);
      this.setText('objDist', `距离 ≈ ${m.objective.distance} m`);
    } else {
      this.setHidden('obj', true);
    }
    if (m.trackedQuest) {
      this.setHidden('quest', false);
      this.setText('questTitle', m.trackedQuest.title);
      this.setText('questStep', m.trackedQuest.stepText);
      this.setText('questDist', typeof m.trackedQuest.distance === 'number' ? `≈ ${m.trackedQuest.distance} m` : '');
    } else {
      this.setHidden('quest', true);
    }

    /* compass + markers */
    this.renderMarkers(m);
    this.setText('locLabel', m.location ?? m.regionTitle);

    /* danger */
    if (m.danger?.chasing) {
      this.setHidden('danger', false);
      this.setText('dangerLabel', m.danger.label ?? '被恐龙追猎');
      this.setStyle('dangerFill', 'width', `${Math.round(clamp(m.danger.level, 0, 1) * 100)}%`);
      const dir = typeof m.danger.direction === 'number' ? m.danger.direction : null;
      if (dir !== null) {
        const deg = (dir * 180) / Math.PI + 90;
        this.setStyle('dangerArrow', 'transform', `rotate(${deg.toFixed(0)}deg)`);
      }
    } else {
      this.setHidden('danger', true);
    }
    this.setStyle('dangerfx', 'opacity', String(clamp((m.danger?.level ?? 0) * 0.55 + (m.danger?.chasing ? 0.12 : 0), 0, 0.7).toFixed(2)));

    /* boss */
    if (m.boss) {
      this.setHidden('boss', false);
      this.setText('bossName', m.boss.name);
      this.setText('bossHp', `${Math.max(0, Math.round(m.boss.hp))} / ${Math.round(m.boss.maxHp)}`);
      this.setStyle('bossFill', 'width', `${clamp((m.boss.hp / Math.max(1, m.boss.maxHp)) * 100, 0, 100).toFixed(1)}%`);
      const enraged = !!m.boss.enraged;
      this.setClass('boss', 'is-enraged', enraged);
      this.setText('bossTag', enraged ? '暴怒' : '追猎中');
      this.setHidden('bossTag', false);
      this.refs.boss?.setAttribute('data-enraged', enraged ? 'true' : 'false');
    } else {
      this.setHidden('boss', true);
    }

    /* event banner */
    if (m.eventBanner) {
      this.setHidden('event', false);
      this.setText('eventTitle', m.eventBanner.title);
      this.setText('eventDetail', m.eventBanner.detail ?? '');
      const kind = m.eventBanner.kind ?? 'info';
      this.setClass('event', 'is-danger', /danger|attack|trex|hunt|storm|power/.test(kind));
      const evIco = /storm|power/.test(kind) ? 'ui:storm' : /danger|attack|hunt/.test(kind) ? 'ui:danger' : 'ui:radio';
      const sig = `${evIco}:${img[`icon:${evIco}`] ? 'i' : 'f'}`;
      if (this.cache.eventIcoSig !== sig) {
        this.cache.eventIcoSig = sig;
        if (this.refs.eventIco) this.refs.eventIco.innerHTML = iconHtml(img, evIco, 18);
      }
    } else {
      this.setHidden('event', true);
    }

    /* badges */
    this.setHidden('hiddenBadge', !m.hidden);
    const safeOn = m.safehouse.inSafehouse || m.safehouse.inRange;
    this.setHidden('safeBadge', !safeOn);
    if (safeOn) this.setText('safeText', m.safehouse.inSafehouse ? '安全屋中' : `安全屋 · ${m.safehouse.name ?? ''}`);
    this.setClass('safeBadge', 'is-inside', m.safehouse.inSafehouse);

    /* vitals */
    const hpPct = clamp(m.hp / Math.max(1, m.maxHp), 0, 1);
    this.setText('hpNum', String(Math.max(0, Math.round(m.hp))));
    this.setStyle('hpFill', 'width', `${(hpPct * 100).toFixed(1)}%`);
    this.setClass('hpFill', 'is-low', hpPct <= 0.28);
    this.setClass('hpFill', 'is-mid', hpPct > 0.28 && hpPct <= 0.55);
    const hpEl = this.refs.hpFill?.parentElement;
    if (hpEl) hpEl.dataset.low = hpPct <= 0.28 ? '1' : '0';
    this.setStyle('staFill', 'width', `${(clamp(m.stamina / Math.max(1, m.maxStamina), 0, 1) * 100).toFixed(1)}%`);
    this.setClass('staFill', 'is-low', m.stamina / Math.max(1, m.maxStamina) <= 0.25);

    const syrSig = `${m.syringes}:${m.syringeCap}`;
    if (this.cache.syrSig !== syrSig) {
      this.cache.syrSig = syrSig;
      const pips: string[] = [];
      for (let i = 0; i < Math.max(0, m.syringeCap); i += 1) pips.push(`<i class="${i < m.syringes ? 'is-on' : ''}"></i>`);
      if (this.refs.syrPips) this.refs.syrPips.innerHTML = m.syringeCap > 0 ? pips.join('') : '<span class="v2-syr-none">无</span>';
      this.setText('syrNum', `${m.syringes} / ${m.syringeCap}`);
      this.setClass('syrRow', 'is-empty', m.syringes <= 0);
    }
    this.setText('medkits', String(m.medkits));
    this.setText('batteries', String(m.batteries));
    this.setText('decoys', String(m.decoys));
    this.setText('traps', String(m.traps));

    /* flashlight */
    this.setText('flashState', m.flashlight.on ? '开' : '关');
    this.setClass('flashChip', 'is-on', m.flashlight.on);
    const bat = clamp(m.flashlight.battery, 0, 100);
    this.setStyle('flashFill', 'width', `${bat.toFixed(0)}%`);
    this.setText('flashPct', `${Math.round(bat)}%`);
    this.setClass('flashChip', 'is-low', bat <= 20);

    /* skill */
    this.setText('skillName', m.skill.name);
    const ready = m.skill.ready && m.skill.cooldown <= 0.02;
    this.setText('skillState', ready ? '就绪' : `${m.skill.cooldown.toFixed(1)}s`);
    this.setClass('skillChip', 'is-ready', ready);
    this.setClass('skillChip', 'is-cooling', !ready);
    const cdPct = ready ? 100 : clamp(1 - m.skill.cooldown / Math.max(0.01, m.skill.cooldownMax), 0, 1) * 100;
    this.setStyle('skillFill', 'width', `${cdPct.toFixed(1)}%`);
    this.touch.updateSkill(ready, m.skill.cooldown, m.skill.name);

    /* weapon */
    this.renderWeapon(m);
    this.touch.update(m);
    this.touch.updatePrompt(m.prompt?.text ?? null);

    /* prompt / radio / hint / crosshair */
    if (m.prompt) {
      this.setHidden('prompt', false);
      this.setText('promptText', m.prompt.text);
      this.setText('promptKey', m.touch ? '互动' : (m.prompt.key ?? 'E'));
    } else {
      this.setHidden('prompt', true);
    }
    if (m.radio) {
      this.setHidden('radio', false);
      this.setText('radioSpeaker', m.radio.speaker);
      this.setText('radioText', m.radio.text);
    } else {
      this.setHidden('radio', true);
    }
    if (m.controlsHint) {
      this.setHidden('hint', false);
      this.setText('hint', m.controlsHint);
    } else {
      this.setHidden('hint', true);
    }
    this.setHidden('crosshair', !m.aiming || !!m.touch);
    this.setClass('crosshair', 'is-aiming', !!m.aiming);

    /* hurt flash */
    const hurt = clamp(m.hurtFlash, 0, 1);
    this.setStyle('hurt', 'opacity', String(hurt.toFixed(2)));
    this.setClass('el', 'is-hurt', hurt > 0.15);
    this.el.dataset.phase = m.time.phase;
    this.el.dataset.lowHp = hpPct <= 0.28 ? '1' : '0';
    this.el.dataset.hidden = m.hidden ? '1' : '0';
    this.el.dataset.touch = m.touch ? '1' : '0';
    // Touch layout: keep the prompt/radio stack clear of the top-center stack
    // (compass + danger + boss + event), the left vitals and the action pad.
    if (m.touch) {
      const tc = this.el.querySelector<HTMLElement>('.v2-hud-tc');
      const bottom = tc && this.el.offsetParent !== null ? tc.getBoundingClientRect().bottom : 0;
      const top = Math.max(126, Math.round(bottom + 8));
      const k = `bcTop:${top}`;
      if (this.cache.bcTop !== k) {
        this.cache.bcTop = k;
        this.el.style.setProperty('--bc-top', `${top}px`);
      }
    }
  }

  private renderMarkers(m: HudModel): void {
    const sig = JSON.stringify(m.markers) + '|' + m.markers.length;
    if (this.cache.markerSig === sig) return;
    this.cache.markerSig = sig;
    const host = this.refs.marks;
    if (!host) return;
    if (!m.markers.length) {
      host.innerHTML = '';
      this.setText('markerCount', '无标记');
      return;
    }
    const LABEL_PRIORITY: Partial<Record<MarkerKind, number>> = {
      objective: 0, trex: 1, quest: 2, safehouse: 3, exit: 4,
    };
    const pctOf = (angle: number): { pct: number; edge: boolean } => {
      const raw = angle / (Math.PI / 2);
      return { pct: 50 + clamp(raw, -1, 1) * 50, edge: Math.abs(raw) > 1.02 };
    };
    // 1) Decide labels by priority first, so the objective always wins over a
    //    nearby safehouse/quest label; skip crowded, edge and duplicate-safehouse ones.
    const labelSet = new Set<HudMarker>();
    const labeled: Array<{ angle: number; kind: MarkerKind }> = [];
    const byPriority = [...m.markers].sort((a, b) => {
      const pa = LABEL_PRIORITY[a.kind] ?? 99;
      const pb = LABEL_PRIORITY[b.kind] ?? 99;
      return pa - pb || Math.abs(a.angle) - Math.abs(b.angle);
    });
    for (const mk of byPriority) {
      const pr = LABEL_PRIORITY[mk.kind];
      if (pr === undefined || !mk.label) continue;
      const { pct, edge } = pctOf(mk.angle);
      if (edge || pct <= 7 || pct >= 93) continue;
      if (mk.kind === 'safehouse' && labeled.some((l) => l.kind === 'safehouse')) continue;
      if (labeled.some((l) => Math.abs(l.angle - mk.angle) < 0.46)) continue;
      if (labeled.length >= 4) continue;
      labelSet.add(mk);
      labeled.push({ angle: mk.angle, kind: mk.kind });
    }
    // 2) Render all markers (dots), stagger same-bearing clusters vertically.
    const sorted = [...m.markers].sort((a, b) => Math.abs(a.angle) - Math.abs(b.angle));
    const placed: Array<{ angle: number }> = [];
    const parts: string[] = [];
    for (const mk of sorted) {
      const meta = MARKER_META[mk.kind] ?? MARKER_META.objective;
      const { pct, edge } = pctOf(mk.angle);
      const stack = placed.filter((p) => Math.abs(p.angle - mk.angle) < 0.16).length;
      placed.push({ angle: mk.angle });
      const label = labelSet.has(mk) ? (mk.label ?? '') : '';
      parts.push(
        `<span class="v2-cmark ${meta.cls} ${edge ? 'is-edge' : ''} ${label ? 'has-label' : ''}" data-kind="${mk.kind}" data-label="${label ? '1' : '0'}"
          style="left:${pct.toFixed(2)}%;--stack:${stack}" title="${esc(mk.label || meta.label)} · ${mk.distance}m">
          <i class="v2-cmark-dot">${meta.glyph}</i>
          ${label ? `<b class="v2-cmark-label">${esc(label)}</b>` : ''}
        </span>`,
      );
    }
    host.innerHTML = parts.join('');
    const obj = m.markers.filter((x) => x.kind === 'objective').length;
    this.setText('markerCount', obj ? `目标 ${obj}` : `${m.markers.length} 个标记`);
  }

  private renderWeapon(m: HudModel): void {
    const w: HudWeapon = m.weapon;
    const slotLabel: Record<string, string> = { primary1: '主武器 I', primary2: '主武器 II', tool: '工具' };
    this.setText('weaponSlot', slotLabel[w.slot] ?? '武器');
    this.setText('weaponName', w.name);
    const enName = /[A-Za-z]/.test(w.name) ? '' : w.isTool ? 'MELEE TOOL' : 'FIREARM';
    this.setText('weaponEn', enName);
    if (w.isTool) {
      this.setText('ammoMag', '近战');
      this.setText('ammoReserve', '');
      this.setText('ammoLabel', '无需弹药');
      this.setHidden('ammoSep', true);
    } else {
      this.setText('ammoMag', String(w.mag));
      this.setText('ammoReserve', String(w.reserve));
      this.setText('ammoLabel', '弹匣 / 备弹');
    }
    this.setClass('ammoMag', 'is-empty', !w.isTool && w.mag <= 0);
    this.setClass('ammoMag', 'is-low', !w.isTool && w.mag > 0 && w.mag <= Math.max(1, Math.floor(w.magSize * 0.25)));
    this.setHidden('reload', !w.reloading);
    this.setClass('weaponBox', 'is-reloading', !!w.reloading);
    this.setClass('weaponBox', 'is-tool', !!w.isTool);

    const slotsSig = JSON.stringify(m.otherWeapons.map((o) => [o.slot, o.id, o.active, o.icon]));
    if (this.cache.slotsSig !== slotsSig) {
      this.cache.slotsSig = slotsSig;
      const host = this.refs.slots;
      if (host) {
        host.innerHTML = m.otherWeapons
          .map((o, i) => {
            const key = o.slot === 'primary1' ? '1' : o.slot === 'primary2' ? '2' : '3';
            return `<span class="v2-slot ${o.active ? 'is-active' : ''}" data-slot="${o.slot}">
              <span class="v2-slot-key">${key}</span>
              <span class="v2-slot-ico">${iconHtml(this.img(), o.icon, 16)}</span>
              <span class="v2-slot-name">${esc(o.name)}</span>
            </span>`;
          })
          .join('');
      }
    }
  }
}

/* ----------------------------- Touch controls ---------------------------- */

class TouchControls {
  private readonly sticks: Array<{
    kind: 'move' | 'aim';
    el: HTMLElement;
    knob: HTMLElement;
    pointerId: number | null;
    active: boolean;
  }> = [];
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private readonly releaseFns: Array<() => void> = [];
  private visible = false;
  /** Touch buttons act on pointerdown; swallow the trailing synthetic click so it
   *  can't land on a modal control that just appeared under the finger (e.g.
   *  touch-pause at the top-right vs pause-close at the same coordinates). */
  private suppressClickUntil = 0;
  private readonly swallowClick = (e: Event): void => {
    if (performance.now() < this.suppressClickUntil) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
  };

  constructor(private readonly host: ScreenHost, private readonly onPause: () => void, private readonly root: HTMLElement) {
    window.addEventListener('click', this.swallowClick, true);
    this.root.querySelectorAll<HTMLElement>('[data-stick]').forEach((el) => {
      const kind: 'move' | 'aim' = el.dataset.stick === 'aim' ? 'aim' : 'move';
      const knob = el.querySelector<HTMLElement>('[data-knob]')!;
      const entry = { kind, el, knob, pointerId: null as number | null, active: false };
      this.sticks.push(entry);
      this.bindStick(entry);
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-touch]').forEach((btn) => {
      const action = btn.dataset.touch as TouchAction | 'pause';
      this.buttons.set(action, btn);
      this.bindButton(btn, action);
    });
  }

  private bindStick(st: { kind: 'move' | 'aim'; el: HTMLElement; knob: HTMLElement; pointerId: number | null; active: boolean }): void {
    const R = 46;
    const setKnob = (dx: number, dy: number): void => {
      st.knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    };
    const reset = (): void => {
      st.active = false;
      st.pointerId = null;
      setKnob(0, 0);
      st.el.classList.remove('is-active');
      if (st.kind === 'move') {
        this.host.hooks.onTouchMove(0, 0);
        this.host.hooks.onTouchSprint(false);
      } else {
        this.host.hooks.onTouchAim(0, 0, false);
      }
    };
    const move = (e: PointerEvent): void => {
      const r = st.el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const len = Math.hypot(dx, dy);
      if (len > R) {
        dx = (dx / len) * R;
        dy = (dy / len) * R;
      }
      setKnob(dx, dy);
      const nx = clamp(dx / R, -1, 1);
      const ny = clamp(dy / R, -1, 1);
      if (st.kind === 'move') {
        this.host.hooks.onTouchMove(nx, ny);
        const mag = Math.hypot(nx, ny);
        this.host.hooks.onTouchSprint(mag > 0.92);
      } else {
        const mag = Math.hypot(nx, ny);
        this.host.hooks.onTouchAim(nx, ny, mag > 0.28);
      }
    };
    const down = (e: PointerEvent): void => {
      if (st.pointerId !== null) return;
      e.preventDefault();
      e.stopPropagation();
      st.pointerId = e.pointerId;
      st.active = true;
      st.el.classList.add('is-active');
      try {
        st.el.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      move(e);
    };
    const up = (e: PointerEvent): void => {
      if (st.pointerId !== e.pointerId) return;
      e.preventDefault();
      e.stopPropagation();
      try {
        st.el.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      reset();
    };
    st.el.addEventListener('pointerdown', down);
    st.el.addEventListener('pointermove', (e) => {
      if (st.pointerId === e.pointerId) move(e);
    });
    st.el.addEventListener('pointerup', up);
    st.el.addEventListener('pointercancel', up);
    st.el.addEventListener('lostpointercapture', (e) => {
      if (st.pointerId === e.pointerId) reset();
    });
    st.el.addEventListener('contextmenu', (e) => e.preventDefault());
    this.releaseFns.push(reset);
  }

  private bindButton(btn: HTMLButtonElement, action: TouchAction | 'sprint'): void {
    let holdTimer = 0;
    const stopHold = (): void => {
      if (holdTimer) {
        window.clearInterval(holdTimer);
        holdTimer = 0;
      }
      btn.classList.remove('is-pressed');
      if (action === 'sprint') this.host.hooks.onTouchSprint(false);
    };
    const press = (e: Event): void => {
      e.preventDefault();
      e.stopPropagation();
      // Ignore the browser's follow-up click for this tap (it is only used for
      // keyboard activation, where e.detail === 0 and no pointerdown happened).
      this.suppressClickUntil = performance.now() + 420;
      btn.classList.add('is-pressed');
      if (action === 'pause') {
        // Open the pause modal immediately on pointerdown; suppressClickUntil (set above)
        // swallows the browser's synthesized follow-up click, which would otherwise land
        // on the freshly mounted pause screen's close button and instantly close it.
        window.setTimeout(() => btn.classList.remove('is-pressed'), 150);
        this.onPause();
        return;
      }
      if (action === 'sprint') {
        // Hold to sprint; release fires onTouchSprint(false).
        this.host.hooks.onTouchSprint(true);
        btn.classList.add('is-held');
        return;
      }
      if (action === 'fire') {
        // Independent fire button: tap fires once; hold repeats (right stick push also auto-fires).
        this.host.hooks.onTouchAction('fire');
        if (!holdTimer) {
          holdTimer = window.setInterval(() => this.host.hooks.onTouchAction('fire'), 140);
        }
        return;
      }
      window.setTimeout(() => btn.classList.remove('is-pressed'), 150);
      this.host.hooks.onTouchAction(action);
    };
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', stopHold);
    btn.addEventListener('pointercancel', stopHold);
    btn.addEventListener('pointerleave', stopHold);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    btn.addEventListener('click', (e) => {
      if (action === 'pause') {
        // Pointer/touch already opened pause on pointerdown; only keyboard/programmatic
        // activation (e.detail === 0) needs the click path.
        if (e.detail === 0) {
          e.preventDefault();
          e.stopPropagation();
          btn.classList.add('is-pressed');
          window.setTimeout(() => btn.classList.remove('is-pressed'), 150);
          this.onPause();
        }
        return;
      }
      // Keyboard / programmatic click support (pointerdown already handled touch).
      if (e.detail === 0 && action !== 'sprint' && action !== 'fire') press(e);
    });
    this.releaseFns.push(stopHold);
  }

  setVisible(visible: boolean): void {
    if (this.visible === visible) return;
    this.visible = visible;
    this.root.hidden = !visible;
    if (!visible) this.releaseAll();
  }

  releaseAll(): void {
    for (const fn of this.releaseFns) fn();
  }

  dispose(): void {
    window.removeEventListener('click', this.swallowClick, true);
    this.releaseAll();
  }

  refreshImages(): void {
    // Touch buttons are mostly static icons; updated with the agent's icon art where available.
    refreshIcons(this.root, this.host.images);
  }

  update(_m: HudModel): void {
    /* per-frame touch state is driven by cooldown/medkit badges below */
  }

  updateSkill(ready: boolean, cooldown: number, name: string): void {
    const btn = this.buttons.get('skill');
    if (!btn) return;
    const badge = btn.querySelector<HTMLElement>('[data-tbtn-badge="skill"]');
    if (badge) badge.textContent = ready ? '' : cooldown.toFixed(1);
    btn.classList.toggle('is-ready', ready);
    btn.classList.toggle('is-cooling', !ready);
    btn.setAttribute('aria-label', ready ? `${name}（就绪）` : `${name}（冷却 ${cooldown.toFixed(1)} 秒）`);
  }

  updatePrompt(promptText: string | null): void {
    const btn = this.buttons.get('interact');
    if (!btn) return;
    btn.classList.toggle('is-available', !!promptText);
    const label = btn.querySelector<HTMLElement>('.v2-tbtn-label');
    if (label) label.textContent = promptText ? '交互' : '交互';
  }
}

/** Shared helper for external callers that need a11y labels. */
export function touchActionLabel(action: TouchAction): string {
  const map: Record<TouchAction, string> = {
    fire: '开火', reload: '换弹', switch: '切枪', dodge: '闪避', interact: '交互',
    skill: '技能', flashlight: '手电', medkit: '医疗包', pause: '暂停',
  };
  return map[action] ?? action;
}
