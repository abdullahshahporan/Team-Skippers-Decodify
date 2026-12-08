import Phaser from 'phaser';
import { DEPTH, GAME, REDUCED_MOTION, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { PHASE_COLOR, TEX } from '@/core/textures';
import { levelUsesPhase } from '@/data/legend';
import { TUTORIAL, getLevel } from '@/levels/worlds';
import type { GameScene } from '@/scenes/GameScene';
import { gameState } from '@/systems/GameState';
import { settings, touchControlsWanted } from '@/systems/Settings';
import { Button } from '@/ui/Button';
import { ControlsCard } from '@/ui/ControlsCard';
import { TouchControls } from '@/ui/TouchControls';
import { formatTime } from '@/utils/math';
import type { Phase } from '@/types';

/**
 * Heads-up display, running as a parallel scene above the game.
 *
 * It listens to the event bus rather than reaching into GameScene. That keeps
 * the HUD replaceable: delete this file and the game still runs.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private deathsText!: Phaser.GameObjects.Text;
  private phaseBadge?: Phaser.GameObjects.Container;
  private phaseBox?: Phaser.GameObjects.Rectangle;
  private phaseLabel?: Phaser.GameObjects.Text;
  private pulse?: Phaser.GameObjects.Rectangle;
  private currentPhase: Phase = 'A';
  private touch?: TouchControls;
  private usesPhase = false;
  private tipText?: Phaser.GameObjects.Text;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    const level = getLevel(this.levelId);

    this.add
      .rectangle(0, 0, GAME.WIDTH, 54, 0x0b1220, 0.5)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.add.image(30, 27, TEX.coin).setScrollFactor(0).setDepth(DEPTH.hud);

    this.coinsText = this.add
      .text(48, 27, '', { fontFamily: GAME.FONT, fontSize: '18px', color: '#ffe9a8' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(136, 27, '', { fontFamily: GAME.MONO, fontSize: '14px', color: '#dbe7ff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH / 2, 16, level?.name ?? '', {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000088', 3);

    this.timerText = this.add
      .text(GAME.WIDTH / 2, 40, '', { fontFamily: GAME.MONO, fontSize: '13px', color: '#c9d6e8' })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud);

    this.deathsText = this.add
      .text(GAME.WIDTH - 150, 27, '', { fontFamily: GAME.MONO, fontSize: '13px', color: '#c9d6e8' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.livesText = this.add
      .text(GAME.WIDTH - 62, 27, '', { fontFamily: GAME.FONT, fontSize: '20px', color: '#ff8ba5' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH - 24, 27, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);
    // A 52 px target around the small glyph, so a thumb can hit it.
    this.add
      .zone(GAME.WIDTH - 26, 27, 52, 52)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    this.toast = this.add
      .text(GAME.WIDTH / 2, 122, '', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        color: '#ffffff',
        backgroundColor: '#0b1220cc',
        padding: { x: 14, y: 8 },
        align: 'center',
        wordWrap: { width: 620 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.refreshStats();
    this.refreshTimer();
    // 10 Hz is plenty for a tenths display and far cheaper than every frame.
    this.time.addEvent({ delay: 100, loop: true, callback: () => this.refreshTimer() });

    const usesPhase = level ? levelUsesPhase(level) : false;
    this.usesPhase = usesPhase;
    if (usesPhase) this.createPhaseBadge();
    if (this.levelId === TUTORIAL.id) this.createTutorialUi();

    this.unsubscribers.push(
      bus.on('deaths:changed', () => this.refreshStats()),
      bus.on('phase:changed', ({ phase }) => this.onPhase(phase)),
      bus.on('phase:denied', () => this.onDenied()),
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('toast', ({ text }) => this.showToast(text)),
      bus.on('tutorial:tip', (tip) => this.showTip(tip)),
      bus.on('settings:changed', () => this.syncTouch()),
    );


    this.syncTouch();

    const card = new ControlsCard(this, { touch: touchControlsWanted(), withPhase: usesPhase });
    this.input.keyboard?.on('keydown-H', () => card.toggle());
    // Only on a fresh start: not after a respawn or a window resize (both restart this scene).
    const fresh = gameState.deaths === 0 && gameState.elapsedMs < 500;
    if (fresh && this.levelId !== TUTORIAL.id) this.time.delayedCall(300, () => card.show());

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  private refreshStats(): void {
    this.coinsText.setText(`${gameState.coins}`);
    this.scoreText.setText(`SCORE ${gameState.score}`);
    const filled = '♥'.repeat(gameState.lives);
    const empty = '♡'.repeat(Math.max(0, gameState.maxLives - gameState.lives));
    this.livesText.setText(filled + empty);
    this.deathsText.setText(`deaths ${gameState.deaths}`);
  }

  /** Show or hide the on-screen buttons to match Settings. */
  private syncTouch(): void {
    const want = touchControlsWanted();
    if (want && !this.touch) this.touch = new TouchControls(this, this.usesPhase);
    if (!want && this.touch) {
      this.touch.destroy();
      this.touch = undefined;
    }
  }

  /* ----------------------------------------------------------- tutorial */

  private createTutorialUi(): void {
    // Tips replace the toast line, so toasts move below them.
    this.toast.setY(160);
    this.tipText = this.add
      .text(GAME.WIDTH / 2, 104, '', {
        fontFamily: GAME.FONT,
        fontSize: '18px',
        color: '#ffffff',
        backgroundColor: '#0b1220e6',
        padding: { x: 16, y: 9 },
        align: 'center',
        wordWrap: { width: 540 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    new Button(this, GAME.WIDTH - 96, 82, 'Skip tutorial', {
      width: 160,
      height: 36,
      onClick: () => (this.scene.get(SCENES.GAME) as GameScene).skipTutorial(),
    }).setDepth(DEPTH.hud);
    if (!touchControlsWanted()) {
      this.add
        .text(GAME.WIDTH - 96, 108, 'or press ENTER', { fontFamily: GAME.MONO, fontSize: '11px', color: '#9fb4cc' })
        .setOrigin(0.5, 0)
        .setDepth(DEPTH.hud);
    }

    // The first tip may have fired before this scene existed.
    const tip = (this.scene.get(SCENES.GAME) as GameScene).currentTip();
    if (tip) this.showTip(tip);
  }

  private showTip(tip: { text: string; step: number; total: number }): void {
    if (!this.tipText) return;
    this.tweens.killTweensOf(this.tipText);
    this.tipText.setText(`${tip.step}/${tip.total}   ${tip.text}`).setAlpha(0).setY(112);
    this.tweens.add({ targets: this.tipText, alpha: 1, y: 104, duration: 220, ease: 'Cubic.easeOut' });
  }

  private refreshTimer(): void {
    this.timerText.setText(formatTime(gameState.elapsedMs));
  }

  /* ------------------------------------------------------------- phase */

  private createPhaseBadge(): void {
    this.phaseBox = this.add.rectangle(0, 0, 112, 26, 0x0b1220, 0.85).setStrokeStyle(2, 0xffffff);
    this.phaseLabel = this.add
      .text(0, 0, '', { fontFamily: GAME.MONO, fontSize: '13px', fontStyle: 'bold', color: '#ffffff' })
      .setOrigin(0.5);
    this.phaseBadge = this.add
      .container(76, 74, [this.phaseBox, this.phaseLabel])
      .setDepth(DEPTH.hud);

    this.add
      .text(140, 74, touchControlsWanted() ? 'tap X' : 'X flip', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#9fb4cc',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    // Full-screen tint that flashes softly on every flip.
    this.pulse = this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0xffffff, 1)
      .setOrigin(0)
      .setDepth(DEPTH.hud - 2)
      .setAlpha(0);

    this.currentPhase = 'A';
    this.paintPhase('A');
  }

  private paintPhase(phase: Phase): void {
    const color = PHASE_COLOR[phase];
    this.phaseBox?.setStrokeStyle(2, color);
    this.phaseLabel?.setText(phase === 'A' ? 'PHASE A cyan' : 'PHASE B pink').setColor(
      phase === 'A' ? '#36e2ff' : '#ff4fd8',
    );
  }

  private onPhase(phase: Phase): void {
    this.currentPhase = phase;
    this.paintPhase(phase);
    if (this.phaseBadge) {
      this.tweens.killTweensOf(this.phaseBadge);
      this.phaseBadge.setScale(1);
      this.tweens.add({
        targets: this.phaseBadge,
        scale: 1.12,
        duration: 80,
        yoyo: true,
        ease: 'Sine.easeOut',
      });
    }
    if (this.pulse && settings.graphics !== 'low') {
      this.tweens.killTweensOf(this.pulse);
      this.pulse.setFillStyle(PHASE_COLOR[phase], 1).setAlpha(REDUCED_MOTION ? 0.06 : 0.14);
      this.tweens.add({ targets: this.pulse, alpha: 0, duration: 220, ease: 'Sine.easeOut' });
    }
  }

  /** A short shake with no overshoot: "that flip was refused". */
  private onDenied(): void {
    if (!this.phaseBadge) return;
    this.tweens.killTweensOf(this.phaseBadge);
    this.phaseBadge.setX(76).setScale(1);
    this.phaseBox?.setStrokeStyle(2, 0xff6b6b);
    if (!REDUCED_MOTION) {
      this.tweens.add({
        targets: this.phaseBadge,
        x: { from: 70, to: 76 },
        duration: 50,
        repeat: 2,
        ease: 'Sine.easeInOut',
      });
    }
    // Read the phase when the timer fires: a successful flip may have happened since.
    this.time.delayedCall(260, () => this.paintPhase(this.currentPhase));
  }

  private showToast(text: string): void {
    this.tweens.killTweensOf(this.toast);
    this.toast.setText(text).setAlpha(0);

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      duration: 180,
      onComplete: () => {
        this.time.delayedCall(4200, () => {
          this.tweens.add({ targets: this.toast, alpha: 0, duration: 400 });
        });
      },
    });
  }

  private pauseGame(): void {
    if (this.scene.isPaused(SCENES.GAME)) return;
    this.scene.pause(SCENES.GAME);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId });
  }
}
