import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A respawn beacon. Touch it and later deaths send you back here instead of
 * the level start (with progress rolled back to this moment).
 */
export class Checkpoint extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  lit = false;
  /** Where the player respawns: the centre of the tile it was placed on. */
  readonly spawnX: number;
  readonly spawnY: number;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.checkpoint, 0);
    this.spawnX = x;
    this.spawnY = y;
    // Anchored at the bottom like the goal, so it stands on the tile's floor.
    this.setOrigin(0.5, 1);
    this.y = y + GAME.TILE_SIZE / 2;
    this.setDepth(DEPTH.items);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.checkpoints.add(this);

    const active = gameState.checkpoint;
    if (active && active.x === x && active.y === y) this.light(false);
  }

  light(animate = true): void {
    this.lit = true;
    this.setFrame(1);
    if (!animate) return;
    this.scene.tweens.add({
      targets: this,
      scaleX: 1.25,
      scaleY: 1.12,
      duration: 110,
      yoyo: true,
      ease: 'Sine.easeOut',
    });
  }
}
