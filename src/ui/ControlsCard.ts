import Phaser from 'phaser';
import { DEPTH, GAME, REDUCED_MOTION } from '@/config/game';

/** How long the card stays up at level start, ms. */
const SHOW_MS = 5000;
const WIDTH = 272;
const ROW = 25;
const PAD = 14;

type Row = [keys: string[], label: string];

function keyboardRows(withPhase: boolean): Row[] {
  return [
    [['←', '→', 'A', 'D'], 'Move'],
    [['Space', 'W'], 'Jump, hold = higher'],
    ...(withPhase ? ([[['X', 'K'], 'Flip phase']] as Row[]) : []),
    [['↓', 'S'], 'Drop through'],
    [['Esc', 'P'], 'Pause'],
    [['R'], 'Restart level'],
    [['M'], 'Sound on / off'],
    [['F3'], 'Performance stats'],
  ];
}

function touchRows(withPhase: boolean): Row[] {
  return [
    [['◀ ▶'], 'Hold and slide to walk'],
    [['▲'], 'Jump, hold = higher'],
    ...(withPhase ? ([[['X'], 'Flip phase']] as Row[]) : []),
    [['❚❚'], 'Pause and settings'],
  ];
}

/**
 * "How to play" card: keycaps with labels, top right. It slides in when a
 * level starts, stays for five seconds, and H brings it back.
 */
export class ControlsCard {
  private container: Phaser.GameObjects.Container;
  private hideTimer?: Phaser.Time.TimerEvent;
  private homeX: number;

  constructor(
    private scene: Phaser.Scene,
    options: { touch: boolean; withPhase: boolean },
  ) {
    const rows = options.touch ? touchRows(options.withPhase) : keyboardRows(options.withPhase);
    const height = PAD + 22 + rows.length * ROW + (options.touch ? 0 : 20) + PAD / 2;
    this.homeX = GAME.WIDTH - WIDTH - 12;

    const parts: Phaser.GameObjects.GameObject[] = [
      scene.add
        .rectangle(0, 0, WIDTH, height, 0x0b1220, 0.9)
        .setOrigin(0)
        .setStrokeStyle(1, 0x3a465a),
      scene.add.text(PAD, PAD - 2, 'How to play', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffd166',
      }),
    ];

    // Keycaps first, then every label in one column right of the widest key group.
    let column = 0;
    rows.forEach(([keys], i) => {
      let x = PAD;
      for (const key of keys) x += this.keycap(parts, x, PAD + 30 + i * ROW, key) + 4;
      column = Math.max(column, x);
    });
    rows.forEach(([, label], i) => {
      parts.push(
        scene.add
          .text(column + 8, PAD + 30 + i * ROW, label, { fontFamily: GAME.FONT, fontSize: '13px', color: '#eaf3ff' })
          .setOrigin(0, 0.5),
      );
    });

    if (!options.touch) {
      parts.push(
        scene.add
          .text(PAD, height - PAD / 2 - 12, 'Press H to see this again', {
            fontFamily: GAME.FONT,
            fontSize: '11px',
            color: '#9fb4cc',
          })
          .setOrigin(0, 0.5),
      );
    }

    this.container = scene.add
      .container(this.homeX, 150, parts)
      .setDepth(DEPTH.hud + 1)
      .setAlpha(0)
      .setVisible(false);
  }

  /** Draws one keycap and returns its width. */
  private keycap(parts: Phaser.GameObjects.GameObject[], x: number, y: number, key: string): number {
    const text = this.scene.add
      .text(0, y, key, { fontFamily: GAME.MONO, fontSize: '11px', fontStyle: 'bold', color: '#ffffff' })
      .setOrigin(0.5);
    const w = Math.max(22, Math.ceil(text.width) + 12);
    text.setX(x + w / 2);
    const cap = this.scene.add
      .rectangle(x, y, w, 20, 0x1f2a3a, 1)
      .setOrigin(0, 0.5)
      .setStrokeStyle(1, 0x7d8ea6, 0.9);
    // Darker bottom edge: reads as a physical key.
    const lip = this.scene.add.rectangle(x, y + 10, w, 2, 0x05080d, 0.9).setOrigin(0, 0);
    parts.push(cap, lip, text);
    return w;
  }

  show(): void {
    const c = this.container;
    this.scene.tweens.killTweensOf(c);
    this.hideTimer?.remove();
    c.setVisible(true);
    if (REDUCED_MOTION) c.setAlpha(1).setX(this.homeX);
    else {
      c.setAlpha(0).setX(this.homeX + 24);
      this.scene.tweens.add({ targets: c, alpha: 1, x: this.homeX, duration: 260, ease: 'Cubic.easeOut' });
    }
    this.hideTimer = this.scene.time.delayedCall(SHOW_MS, () => this.hide());
  }

  hide(): void {
    const c = this.container;
    this.hideTimer?.remove();
    this.scene.tweens.killTweensOf(c);
    this.scene.tweens.add({
      targets: c,
      alpha: 0,
      x: REDUCED_MOTION ? this.homeX : this.homeX + 16,
      duration: 220,
      ease: 'Cubic.easeIn',
      onComplete: () => c.setVisible(false),
    });
  }

  toggle(): void {
    if (this.container.visible && this.container.alpha > 0.5) this.hide();
    else this.show();
  }
}
