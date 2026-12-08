/**
 * One global input abstraction: keyboard today, touch (and whatever you add)
 * behind the same four intents.
 *
 * Game code never asks "is Space down?" — it asks for the *intent*:
 * `input.left`, `input.right`, `input.jumpHeld`, `input.consumeJump()`.
 */

const LEFT_KEYS = ['ArrowLeft', 'KeyA'];
const RIGHT_KEYS = ['ArrowRight', 'KeyD'];
const DOWN_KEYS = ['ArrowDown', 'KeyS'];
const JUMP_KEYS = ['Space', 'KeyZ', 'KeyW', 'ArrowUp'];
const PHASE_KEYS = ['KeyX', 'KeyK'];

const CAPTURED = new Set([...LEFT_KEYS, ...RIGHT_KEYS, ...DOWN_KEYS, ...JUMP_KEYS, ...PHASE_KEYS]);

class InputManager {
  private held = new Set<string>();
  private jumpQueued = false;
  private phaseQueued = false;
  private touch = { left: false, right: false, jump: false };

  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    // No preventDefault here: Phaser skips events that are already defaultPrevented,
    // which silently broke menu keys (S, arrows). Phaser's capture list stops scrolling.
    if (CAPTURED.has(event.code)) {
      if (event.repeat) return;
      this.held.add(event.code);
      if (JUMP_KEYS.includes(event.code)) this.jumpQueued = true;
      if (PHASE_KEYS.includes(event.code)) this.phaseQueued = true;
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    if (CAPTURED.has(event.code)) this.held.delete(event.code);
  };

  private onBlur = (): void => {
    this.held.clear();
    this.touch.left = this.touch.right = this.touch.jump = false;
  };

  get left(): boolean {
    return this.touch.left || LEFT_KEYS.some((k) => this.held.has(k));
  }

  get right(): boolean {
    return this.touch.right || RIGHT_KEYS.some((k) => this.held.has(k));
  }

  get down(): boolean {
    return DOWN_KEYS.some((k) => this.held.has(k));
  }

  /** True while a jump button is held — used for variable jump height. */
  get jumpHeld(): boolean {
    return this.touch.jump || JUMP_KEYS.some((k) => this.held.has(k));
  }

  /**
   * Returns true exactly once per jump press. The player calls this every
   * frame; the result feeds the jump buffer.
   */
  consumeJump(): boolean {
    if (!this.jumpQueued) return false;
    this.jumpQueued = false;
    return true;
  }

  /** Returns true exactly once per phase-flip press (X / K / touch). */
  consumePhase(): boolean {
    if (!this.phaseQueued) return false;
    this.phaseQueued = false;
    return true;
  }

  /** Called by on-screen touch buttons. */
  setTouch(action: 'left' | 'right' | 'jump' | 'phase', down: boolean): void {
    if (action === 'phase') {
      if (down) this.phaseQueued = true;
      return;
    }
    this.touch[action] = down;
    if (action === 'jump' && down) this.jumpQueued = true;
  }

  /** Drop transient state between levels so a held key does not leak. */
  clearTransient(): void {
    this.jumpQueued = false;
    this.phaseQueued = false;
  }

  destroy(): void {
    if (typeof window === 'undefined') return;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }
}

export const input = new InputManager();
