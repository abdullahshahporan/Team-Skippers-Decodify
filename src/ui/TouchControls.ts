import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { input } from '@/systems/InputManager';

type Action = 'left' | 'right' | 'jump' | 'phase';

interface Pad {
  action: Action;
  x: number;
  y: number;
  radius: number;
  circle: Phaser.GameObjects.Arc;
  down: boolean;
}

/** Touch zones are bigger than the drawn circles: thumbs are not precise. */
const HIT_SLOP = 1.45;
/** The move pad: a thumb anywhere in this strip steers, sliding left/right works. */
const MOVE_ZONE = { right: 300, top: GAME.HEIGHT - 230 };

/**
 * On-screen controls for touch devices.
 *
 * Every pointer event re-reads all fingers on the screen and works out which
 * actions are held. That makes sliding between buttons and multi-touch (run +
 * jump + flip at once) just work, with no stuck buttons.
 *
 * They feed the same InputManager as the keyboard, so the player code does not
 * know or care which one is in use.
 */
export class TouchControls {
  private pads: Pad[] = [];
  private labels: Phaser.GameObjects.Text[] = [];

  constructor(
    private scene: Phaser.Scene,
    withPhase = false,
  ) {
    const bottom = GAME.HEIGHT - 82;
    this.addPad('left', 84, bottom, 46, '◀');
    this.addPad('right', 200, bottom, 46, '▶');
    this.addPad('jump', GAME.WIDTH - 92, GAME.HEIGHT - 100, 56, '▲');
    if (withPhase) this.addPad('phase', GAME.WIDTH - 222, GAME.HEIGHT - 70, 40, 'X');

    scene.input.on('pointerdown', this.refresh);
    scene.input.on('pointermove', this.refresh);
    scene.input.on('pointerup', this.refresh);
    scene.input.on('pointerupoutside', this.refresh);
    scene.input.on('gameout', this.releaseAll);
  }

  private addPad(action: Action, x: number, y: number, radius: number, glyph: string): void {
    const circle = this.scene.add
      .circle(x, y, radius, 0xffffff, 0.14)
      .setStrokeStyle(2, 0xffffff, 0.4)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    const label = this.scene.add
      .text(x, y, glyph, {
        fontFamily: GAME.FONT,
        fontSize: `${Math.round(radius * 0.75)}px`,
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setAlpha(0.85)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    this.pads.push({ action, x, y, radius, circle, down: false });
    this.labels.push(label);
  }

  /** Which action, if any, a finger at (x, y) is pressing. */
  private actionAt(x: number, y: number): Action | null {
    // The small phase button sits near jump; it wins when the finger is on it.
    for (const pad of this.pads) {
      if (pad.action === 'phase' || pad.action === 'jump') {
        if (Phaser.Math.Distance.Between(x, y, pad.x, pad.y) <= pad.radius * HIT_SLOP) {
          return pad.action;
        }
      }
    }
    if (x <= MOVE_ZONE.right && y >= MOVE_ZONE.top) {
      const left = this.pads[0];
      const right = this.pads[1];
      return x < (left.x + right.x) / 2 ? 'left' : 'right';
    }
    return null;
  }

  private refresh = (): void => {
    const held = new Set<Action>();
    const cam = this.scene.cameras.main;
    for (const pointer of this.scene.input.manager.pointers) {
      if (!pointer.isDown) continue;
      // Pointers are in canvas pixels; the pads are laid out in logical (zoomed) space.
      const at = cam.getWorldPoint(pointer.x, pointer.y);
      const action = this.actionAt(at.x, at.y);
      if (action) held.add(action);
    }
    for (const pad of this.pads) this.setPad(pad, held.has(pad.action));
  };

  private releaseAll = (): void => {
    for (const pad of this.pads) this.setPad(pad, false);
  };

  /** Only report changes: a repeated "jump down" would queue extra jumps. */
  private setPad(pad: Pad, down: boolean): void {
    if (pad.down === down) return;
    pad.down = down;
    input.setTouch(pad.action, down);
    pad.circle.setFillStyle(0xffffff, down ? 0.36 : 0.14);
    pad.circle.setScale(down ? 0.94 : 1);
  }

  destroy(): void {
    this.releaseAll();
    this.scene.input.off('pointerdown', this.refresh);
    this.scene.input.off('pointermove', this.refresh);
    this.scene.input.off('pointerup', this.refresh);
    this.scene.input.off('pointerupoutside', this.refresh);
    this.scene.input.off('gameout', this.releaseAll);
    this.pads.forEach((pad) => pad.circle.destroy());
    this.labels.forEach((label) => label.destroy());
    this.pads = [];
    this.labels = [];
  }
}
