/**
 * Touch controls for landscape phones/tablets: a captured virtual joystick on
 * the left, attack / dodge / skill / contextual interact buttons on the right.
 * Only shown when the app enables touch mode (`pointer: coarse` or `?touch=1`).
 */
import { gameInput } from '../game/input';
import type { HudState } from './contract';
import type { UiEnv } from './env';
import { clamp, icon, qs } from './dom';

const JOY_TRAVEL = 40;
const JOY_DEADZONE = 0.14;
const DODGE_REFERENCE_CD = 1.5;

type TouchAction = 'attack' | 'dodge' | 'skill' | 'interact';

export class TouchControls {
  readonly root: HTMLElement;
  private readonly env: UiEnv;

  private joyZone: HTMLElement;
  private joyBase: HTMLElement;
  private joyKnob: HTMLElement;
  private btnAttack: HTMLButtonElement;
  private btnDodge: HTMLButtonElement;
  private btnSkill: HTMLButtonElement;
  private btnInteract: HTMLButtonElement;
  private skillCdEl: HTMLElement;
  private dodgeCdEl: HTMLElement;

  private joyPointer: number | null = null;
  private joyCenter = { x: 0, y: 0 };
  private attackPointer: number | null = null;
  private lastAxis = { x: 0, y: 0 };
  private lastSkillTenths = -1;
  private lastDodgeTenths = -1;
  private lastSkillAngle = -1;
  private lastDodgeAngle = -1;
  private lastSkillReady: boolean | null = null;
  private lastDodgeReady: boolean | null = null;
  private lastInteractVisible: boolean | null = null;
  private visible = false;

  constructor(stage: HTMLElement, env: UiEnv) {
    this.env = env;
    this.root = document.createElement('div');
    this.root.className = 'ui-touch ui-layer';
    this.root.dataset.testid = 'touch-controls';
    this.root.hidden = true;
    this.root.setAttribute('aria-label', '触控操作');
    this.root.innerHTML = `
      <div class="ui-touch-joy" data-testid="joystick" role="application" aria-label="移动摇杆">
        <div class="ui-joy-base">
          <span class="ui-joy-tick is-n" aria-hidden="true"></span>
          <span class="ui-joy-tick is-e" aria-hidden="true"></span>
          <span class="ui-joy-tick is-s" aria-hidden="true"></span>
          <span class="ui-joy-tick is-w" aria-hidden="true"></span>
          <span class="ui-joy-ring" aria-hidden="true"></span>
          <span class="ui-joy-knob"><i aria-hidden="true"></i></span>
        </div>
        <span class="ui-joy-caption">移动 <em>MOVE</em></span>
      </div>
      <div class="ui-touch-cluster">
        <button type="button" class="ui-touch-btn ui-touch-interact" data-testid="btn-interact" aria-label="交互" hidden>
          <span class="ui-touch-btn-ring" aria-hidden="true"></span>
          <span class="ui-touch-btn-ico" aria-hidden="true">${icon('hand', 28)}</span>
          <span class="ui-touch-btn-label">交互</span>
          <span class="ui-touch-btn-tag" aria-hidden="true">E</span>
        </button>
        <button type="button" class="ui-touch-btn ui-touch-skill" data-testid="btn-skill" aria-label="技能">
          <span class="ui-touch-btn-ring" aria-hidden="true"></span>
          <span class="ui-touch-btn-ico" aria-hidden="true">${icon('spark', 28)}</span>
          <span class="ui-touch-btn-label">技能</span>
          <span class="ui-touch-btn-cd" data-skill-cd hidden></span>
        </button>
        <button type="button" class="ui-touch-btn ui-touch-dodge" data-testid="btn-dodge" aria-label="闪避">
          <span class="ui-touch-btn-ring" aria-hidden="true"></span>
          <span class="ui-touch-btn-ico" aria-hidden="true">${icon('dash', 26)}</span>
          <span class="ui-touch-btn-label">闪避</span>
          <span class="ui-touch-btn-cd" data-dodge-cd hidden></span>
        </button>
        <button type="button" class="ui-touch-btn ui-touch-attack" data-testid="btn-attack" aria-label="攻击">
          <span class="ui-touch-btn-ring" aria-hidden="true"></span>
          <span class="ui-touch-btn-ico" aria-hidden="true">${icon('claw', 34)}</span>
          <span class="ui-touch-btn-label">攻击</span>
        </button>
      </div>
    `;

    this.joyZone = qs(this.root, '[data-testid="joystick"]');
    this.joyBase = qs(this.root, '.ui-joy-base');
    this.joyKnob = qs(this.root, '.ui-joy-knob');
    this.btnAttack = qs<HTMLButtonElement>(this.root, '[data-testid="btn-attack"]');
    this.btnDodge = qs<HTMLButtonElement>(this.root, '[data-testid="btn-dodge"]');
    this.btnSkill = qs<HTMLButtonElement>(this.root, '[data-testid="btn-skill"]');
    this.btnInteract = qs<HTMLButtonElement>(this.root, '[data-testid="btn-interact"]');
    this.skillCdEl = qs(this.root, '[data-skill-cd]');
    this.dodgeCdEl = qs(this.root, '[data-dodge-cd]');

    this.bindJoystick();
    this.bindButton(this.btnAttack, 'attack');
    this.bindButton(this.btnDodge, 'dodge');
    this.bindButton(this.btnSkill, 'skill');
    this.bindButton(this.btnInteract, 'interact');

    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('pointerup', this.onWindowPointerUp, true);
    window.addEventListener('pointercancel', this.onWindowPointerUp, true);
    window.addEventListener('blur', this.onResetAll);
    document.addEventListener('visibilitychange', this.onVisibility);

    stage.appendChild(this.root);
  }

  /* ------------------------------ joystick ------------------------------ */

  private bindJoystick(): void {
    this.joyZone.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (this.joyPointer !== null) return;
      event.preventDefault();
      this.joyPointer = event.pointerId;
      try {
        this.joyZone.setPointerCapture(event.pointerId);
      } catch {
        /* ignore */
      }
      const rect = this.joyBase.getBoundingClientRect();
      this.joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      this.joyZone.classList.add('is-active');
      this.updateJoystick(event.clientX, event.clientY);
    });
    this.joyZone.addEventListener('pointermove', (event) => {
      if (event.pointerId !== this.joyPointer) return;
      event.preventDefault();
      this.updateJoystick(event.clientX, event.clientY);
    });
    const end = (event: PointerEvent): void => {
      if (event.pointerId !== this.joyPointer) return;
      this.releaseJoystick();
      try {
        if (this.joyZone.hasPointerCapture(event.pointerId)) this.joyZone.releasePointerCapture(event.pointerId);
      } catch {
        /* ignore */
      }
    };
    this.joyZone.addEventListener('pointerup', end);
    this.joyZone.addEventListener('pointercancel', end);
    this.joyZone.addEventListener('lostpointercapture', (event) => {
      if (event.pointerId === this.joyPointer) this.releaseJoystick();
    });
  }

  private updateJoystick(clientX: number, clientY: number): void {
    let dx = clientX - this.joyCenter.x;
    let dy = clientY - this.joyCenter.y;
    const len = Math.hypot(dx, dy);
    if (len > JOY_TRAVEL) {
      dx = (dx / len) * JOY_TRAVEL;
      dy = (dy / len) * JOY_TRAVEL;
    }
    this.joyKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    const mag = Math.min(1, len / JOY_TRAVEL);
    if (mag < JOY_DEADZONE) {
      this.setAxis(0, 0);
      return;
    }
    const scaled = (mag - JOY_DEADZONE) / (1 - JOY_DEADZONE);
    const nx = len > 0 ? dx / (len === 0 ? 1 : Math.max(len, 1) / 1) : 0;
    // Direction is based on the raw pointer vector (screen coordinates).
    const rawLen = len || 1;
    const dirX = (clientX - this.joyCenter.x) / rawLen;
    const dirY = (clientY - this.joyCenter.y) / rawLen;
    void nx;
    // Screen y grows downward; gameInput expects y up.
    this.setAxis(dirX * scaled, -dirY * scaled);
  }

  private setAxis(x: number, y: number): void {
    const ax = Math.round(x * 1000) / 1000;
    const ay = Math.round(y * 1000) / 1000;
    if (ax === this.lastAxis.x && ay === this.lastAxis.y) return;
    this.lastAxis = { x: ax, y: ay };
    gameInput.setTouchAxis(ax, ay);
  }

  private releaseJoystick(): void {
    this.joyPointer = null;
    this.joyZone.classList.remove('is-active');
    this.joyKnob.style.transform = 'translate3d(0, 0, 0)';
    this.setAxis(0, 0);
  }

  /* ------------------------------- buttons ------------------------------ */

  private bindButton(btn: HTMLButtonElement, action: TouchAction): void {
    btn.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      if (btn.disabled) return;
      btn.classList.add('is-pressed');
      btn.dataset.pressed = 'true';
      if (action === 'attack') {
        this.attackPointer = event.pointerId;
        gameInput.setAttackHeld(true);
        gameInput.press('attack');
      } else {
        gameInput.press(action);
      }
    });
    const end = (event: PointerEvent): void => {
      btn.classList.remove('is-pressed');
      btn.dataset.pressed = 'false';
      if (action === 'attack' && this.attackPointer === event.pointerId) {
        this.attackPointer = null;
        gameInput.setAttackHeld(false);
      }
    };
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
    btn.addEventListener('pointerleave', (event) => {
      if (action === 'attack' && this.attackPointer === event.pointerId) {
        this.attackPointer = null;
        gameInput.setAttackHeld(false);
        btn.classList.remove('is-pressed');
        btn.dataset.pressed = 'false';
      }
    });
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private onWindowPointerUp = (event: PointerEvent): void => {
    if (this.attackPointer !== null && event.pointerId === this.attackPointer) {
      this.attackPointer = null;
      gameInput.setAttackHeld(false);
      this.btnAttack.classList.remove('is-pressed');
      this.btnAttack.dataset.pressed = 'false';
    }
    if (this.joyPointer !== null && event.pointerId === this.joyPointer) {
      this.releaseJoystick();
    }
  };

  private onVisibility = (): void => {
    if (document.hidden) this.reset();
  };

  private onResetAll = (): void => {
    this.reset();
  };

  /* ------------------------------ lifecycle ----------------------------- */

  setVisible(visible: boolean): void {
    if (this.visible === visible) {
      if (!visible) this.reset();
      return;
    }
    this.visible = visible;
    this.root.hidden = !visible;
    if (!visible) this.reset();
  }

  isVisible(): boolean {
    return this.visible;
  }

  /** Release every held touch input and re-centre the joystick. */
  reset(): void {
    this.releaseJoystick();
    this.attackPointer = null;
    gameInput.setAttackHeld(false);
    this.lastAxis = { x: 0, y: 0 };
    for (const btn of [this.btnAttack, this.btnDodge, this.btnSkill, this.btnInteract]) {
      btn.classList.remove('is-pressed');
      btn.dataset.pressed = 'false';
    }
  }

  /** Diff-update cooldown rings and the contextual interact button from HUD. */
  update(hud: HudState): void {
    const skillCd = Math.max(0, Number(hud.skillCooldown) || 0);
    const dodgeCd = Math.max(0, Number(hud.dodgeCooldown) || 0);
    const skillMax = Math.max(0.01, Number(hud.skillMaxCooldown) || 1);

    this.updateCooldown(
      this.btnSkill,
      this.skillCdEl,
      skillCd,
      skillCd > 0.02,
      skillCd > 0.02 ? clamp(skillCd / skillMax, 0, 1) : 0,
      'skill',
    );
    this.updateCooldown(
      this.btnDodge,
      this.dodgeCdEl,
      dodgeCd,
      dodgeCd > 0.02,
      dodgeCd > 0.02 ? clamp(dodgeCd / DODGE_REFERENCE_CD, 0, 1) : 0,
      'dodge',
    );

    const showInteract = !!hud.interactPrompt;
    if (showInteract !== this.lastInteractVisible) {
      this.lastInteractVisible = showInteract;
      this.btnInteract.hidden = !showInteract;
      this.btnInteract.classList.toggle('is-available', showInteract);
    }
  }

  private updateCooldown(
    btn: HTMLButtonElement,
    cdEl: HTMLElement,
    remaining: number,
    cooling: boolean,
    ratio: number,
    which: 'skill' | 'dodge',
  ): void {
    const lastReady = which === 'skill' ? this.lastSkillReady : this.lastDodgeReady;
    if (lastReady !== !cooling) {
      if (which === 'skill') this.lastSkillReady = !cooling;
      else this.lastDodgeReady = !cooling;
      btn.classList.toggle('is-cooling', cooling);
      btn.classList.toggle('is-ready', !cooling);
    }
    const tenths = cooling ? Math.ceil(remaining * 10) : 0;
    const lastTenths = which === 'skill' ? this.lastSkillTenths : this.lastDodgeTenths;
    if (tenths !== lastTenths) {
      if (which === 'skill') this.lastSkillTenths = tenths;
      else this.lastDodgeTenths = tenths;
      if (cooling) {
        cdEl.textContent = (tenths / 10).toFixed(1);
        cdEl.hidden = false;
      } else {
        cdEl.hidden = true;
        cdEl.textContent = '';
      }
      btn.setAttribute('aria-label', cooling ? `${which === 'skill' ? '技能' : '闪避'}冷却 ${(tenths / 10).toFixed(1)} 秒` : which === 'skill' ? '技能' : '闪避');
    }
    const angle = Math.round(ratio * 360);
    const lastAngle = which === 'skill' ? this.lastSkillAngle : this.lastDodgeAngle;
    if (angle !== lastAngle) {
      if (which === 'skill') this.lastSkillAngle = angle;
      else this.lastDodgeAngle = angle;
      btn.style.setProperty('--cd', `${angle}deg`);
    }
  }

  destroy(): void {
    this.reset();
    window.removeEventListener('pointerup', this.onWindowPointerUp, true);
    window.removeEventListener('pointercancel', this.onWindowPointerUp, true);
    window.removeEventListener('blur', this.onResetAll);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.root.remove();
  }
}

void clamp;
void icon;
