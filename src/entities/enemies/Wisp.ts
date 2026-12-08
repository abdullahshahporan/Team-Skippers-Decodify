import { PHASE_COLOR, TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';
import { difficultyRules } from '@/systems/Settings';
import type { Phase } from '@/types';

export interface WispOptions {
  /** The frequency it lives on. In the other phase it is a harmless ghost. */
  phase: Phase;
  /** Horizontal patrol half-width, tiles. */
  range: number;
  /** Vertical bob, tiles. */
  amp: number;
  /** Peak horizontal speed, px/s. */
  speed: number;
}

/**
 * A flying static-noise enemy bound to one phase.
 *
 * It follows a fixed sine path (position-driven, no gravity, no tile
 * collision), so its route is predictable and readable. Flip to the other
 * phase and it turns into an outline you can pass through; stay in its phase
 * and you can stomp it.
 */
export class Wisp extends Enemy {
  readonly phase: Phase;

  private t = 0;
  private solid = true;
  private readonly homeX: number;
  private readonly homeY: number;
  private readonly rangePx: number;
  private readonly ampPx: number;
  private readonly freq: number;

  constructor(scene: GameScene, x: number, y: number, options: WispOptions) {
    super(scene, x, y, TEX.wisp, 0);
    this.phase = options.phase;
    this.homeX = x;
    this.homeY = y;
    const tile = scene.level.tileSize;
    this.rangePx = Math.max(0, options.range) * tile;
    this.ampPx = Math.max(0, options.amp) * tile;
    // Peak speed of x = r·sin(ωt) is r·ω, so ω = speed / r.
    this.freq = this.rangePx > 0 ? options.speed / this.rangePx : 0;
    this.points = 150;
    this.setTint(PHASE_COLOR[this.phase]);
    this.play('wisp-float');

    scene.groups.enemies.add(this);
    // The group applies its defaults on add, so configure the body afterwards.
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.moves = false;
    this.body.setSize(20, 20);
    this.body.setOffset(6, 6);
    this.syncPhase(scene.phase);
  }

  protected tick(_time: number, delta: number): void {
    // Position-driven, so it scales its own clock by game speed and difficulty.
    this.t += (delta * (this.scene as GameScene).speed * difficultyRules().enemySpeed) / 1000;
    this.x = this.homeX + Math.sin(this.t * this.freq) * this.rangePx;
    this.y = this.homeY + Math.sin(this.t * 2.6) * this.ampPx;
    if (this.freq > 0) this.setFlipX(Math.cos(this.t * this.freq) > 0);
    this.syncPhase((this.scene as GameScene).phase);
  }

  private syncPhase(current: Phase): void {
    const active = current === this.phase;
    if (active === this.solid) return;
    this.solid = active;
    this.body.checkCollision.none = !active;
    this.setAlpha(active ? 1 : 0.22);
  }
}
