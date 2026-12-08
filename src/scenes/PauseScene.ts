import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { Button } from '@/ui/Button';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { openSettings } from '@/scenes/SettingsScene';

/** Pause overlay. Runs above the frozen game scene. */
export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    input.clearTransient();
    // The HUD was brought to the top when the level started; the menu must cover it.
    this.scene.bringToTop();

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x05080d, 0.72)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(GAME.WIDTH / 2, 110, 'PAUSED', {
        fontFamily: GAME.FONT,
        fontSize: '52px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Above the dim layer (DEPTH.overlay - 1); at the default depth they were drawn under it.
    const actions: Array<[string, () => void]> = [
      ['Resume', () => this.resume()],
      ['Restart level', () => this.restart()],
      ['Settings', () => openSettings(this)],
      ['Quit to level select', () => this.quit()],
    ];
    const buttons = actions.map(([label, onClick], i) =>
      new Button(this, GAME.WIDTH / 2, 198 + i * 58, label, { primary: i === 0, width: 280, onClick })
        .setDepth(DEPTH.overlay)
        .on('pointerover', () => select(i)),
    );
    let selected = 0;
    const select = (index: number) => {
      selected = (index + buttons.length) % buttons.length;
      buttons.forEach((button, i) => button.setSelected(i === selected));
    };
    select(0);
    this.input.keyboard?.on('keydown-UP', () => select(selected - 1));
    this.input.keyboard?.on('keydown-DOWN', () => select(selected + 1));
    this.input.keyboard?.on('keydown-ENTER', () => actions[selected][1]());

    this.add
      .text(GAME.WIDTH / 2, 436, '↑ ↓  choose     ENTER  confirm     ESC  resume     R  restart     S  settings     Q  quit', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ESC', () => this.resume());
    this.input.keyboard?.on('keydown-P', () => this.resume());
    this.input.keyboard?.on('keydown-R', () => this.restart());
    this.input.keyboard?.on('keydown-Q', () => this.quit());
    this.input.keyboard?.on('keydown-S', () => openSettings(this));
  }

  private resume(): void {
    input.clearTransient();
    this.scene.resume(SCENES.GAME);
    this.scene.stop();
  }

  private restart(): void {
    gameState.restartLevel();
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.GAME, { levelId: this.levelId });
  }

  private quit(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.LEVEL_SELECT);
  }
}
