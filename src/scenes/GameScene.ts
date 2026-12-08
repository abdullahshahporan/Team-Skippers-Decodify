import Phaser from 'phaser';
import { DEPTH, GAME, REDUCED_MOTION, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { sfx, toggleMute } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { createPlayer } from '@/content/player';
import type { Checkpoint } from '@/entities/Checkpoint';
import type { Coin } from '@/entities/Coin';
import type { Enemy } from '@/entities/Enemy';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { Player } from '@/entities/Player';
import type { Spring } from '@/entities/Spring';
import { TUTORIAL, getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { save } from '@/systems/SaveManager';
import { particleScale, settings } from '@/systems/Settings';
import { TuningPanel } from '@/ui/TuningPanel';
import { otherPhase, phaseKind, rectTouchesKind } from '@/utils/phase';
import type { LevelDef, Phase, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
  checkpoints: Phaser.Physics.Arcade.StaticGroup;
}

interface GameSceneData {
  levelId?: string;
}

/** Minimum time between two phase flips, ms. Stops key-spam strobing. */
const FLIP_COOLDOWN_MS = 150;
/** Freeze-frame on a stomp, ms. Makes hits feel heavy. */
const HITSTOP_MS = 60;
/** Fall speed (px/s) above which landing kicks up dust. */
const DUST_FALL_SPEED = 420;
/** Camera: the player moves freely inside this box (half sizes, px) ... */
const DEAD_X = 75;
const DEAD_Y = 45;
/** ... and the camera closes this share of the gap per 60 Hz frame. */
const CAMERA_LERP = 0.14;

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, flip, checkpoint, finish).
 *
 * Deliberately flat — you can read it top to bottom. Systems live in
 * `src/systems` so this file stays about *rules*, not plumbing.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: Player;
  levelDef!: LevelDef;
  /** The real frequency right now. Read by phase-bound entities (Wisp). */
  phase: Phase = 'A';
  /** Game speed multiplier from Settings. Position-driven entities scale by it. */
  speed = 1;
  isTutorial = false;

  private tips: Array<{ x: number; text: string }> = [];
  private tipIndex = -1;
  private bgLayers: Phaser.GameObjects.Graphics[] = [];
  /** Unrounded camera position; the camera itself gets it snapped to screen pixels. */
  private camX = 0;
  private camY = 0;
  private camSnap = true;

  private finished = false;
  private dying = false;
  private tuning?: TuningPanel;
  private nextFlipAt = 0;
  private lastFallSpeed = 0;
  private fx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private phaseColliders?: Record<Phase, Phaser.Physics.Arcade.Collider>;
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const def = getLevel(levelId);
    if (!def) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.phase = 'A';
    this.nextFlipAt = 0;
    this.lastFallSpeed = 0;
    this.phaseColliders = undefined;
    this.platformPrev.clear();
    this.isTutorial = def.id === TUTORIAL.id;
    this.tips = [];
    this.tipIndex = -1;
    // A respawn or restart keeps the level's state; only a new level resets it.
    if (gameState.currentLevelId !== def.id) gameState.startLevel(def.id);
    input.clearTransient();

    this.physics.world.gravity.y = TUNING.gravity;

    const theme = resolveTheme(def.theme);
    this.bgLayers = createBackground(this, theme, (def.map[0]?.length ?? 0) * GAME.TILE_SIZE);

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
      checkpoints: this.physics.add.staticGroup(),
    };

    // One emitter for every burst: no per-hit allocation.
    this.fx = this.add.particles(0, 0, TEX.particle, {
      speed: { min: 60, max: 190 },
      angle: { min: 200, max: 340 },
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      emitting: false,
    });
    this.fx.setDepth(DEPTH.effects);

    this.level = new LevelManager(this, def);
    this.level.build();
    this.tips.sort((a, b) => a.x - b.x);

    const spawn =
      gameState.checkpoint ?? this.level.tileToWorld(def.playerStart.x, def.playerStart.y);
    this.player = createPlayer(this, spawn.x, spawn.y);

    this.setupCamera();
    this.setupCollisions();

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id });
    this.scene.bringToTop(SCENES.HUD);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });

    this.bindKeys();
    this.applySettings();

    const offSettings = bus.on('settings:changed', () => this.applySettings());
    // Leaving the tab, a phone call, or rotating to portrait opens the pause menu.
    const autoPause = () => this.pauseGame();
    const onResize = () => {
      if (window.matchMedia?.('(orientation: portrait) and (pointer: coarse)').matches) this.pauseGame();
    };
    this.game.events.on(Phaser.Core.Events.BLUR, autoPause);
    this.game.events.on(Phaser.Core.Events.HIDDEN, autoPause);
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);

    this.events.once('shutdown', () => {
      offSettings();
      this.game.events.off(Phaser.Core.Events.BLUR, autoPause);
      this.game.events.off(Phaser.Core.Events.HIDDEN, autoPause);
      this.scale.off(Phaser.Scale.Events.RESIZE, onResize);
      // Menus must not inherit the level's speed.
      this.anims.globalTimeScale = 1;
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  /** Called by the `tip` entity while the level is built. */
  addTip(x: number, text: string): void {
    if (text) this.tips.push({ x, text });
  }

  /** The tutorial prompt the player has reached, if any. Read by the HUD on start. */
  currentTip(): { text: string; step: number; total: number } | null {
    const tip = this.tips[this.tipIndex];
    return tip ? { text: tip.text, step: this.tipIndex + 1, total: this.tips.length } : null;
  }

  /** Leave the tutorial for the Title screen. */
  skipTutorial(): void {
    if (!this.isTutorial) return;
    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.TITLE);
  }

  /**
   * Game speed without judder: physics still steps once per 60 Hz frame, but
   * each step covers `speed` x the simulated time.
   */
  private applySettings(): void {
    const speed = settings.speed;
    this.speed = speed;
    this.physics.world.setFPS(GAME.FPS / speed);
    this.physics.world.timeScale = 1 / speed;
    this.time.timeScale = speed;
    this.tweens.timeScale = speed;
    this.anims.globalTimeScale = speed;
    const decor = settings.graphics !== 'low';
    this.bgLayers.forEach((layer) => layer.setVisible(decor));
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;

    gameState.elapsedMs += delta;
    if (input.consumePhase()) this.tryFlip(time);

    this.player.update(time, delta * this.speed);
    if (this.tips.length > 0) this.updateTip();
    this.carryRiders();
    this.landingDust();

    if (this.player.y > this.level.heightPx + 120) this.killPlayer();
  }

  private updateTip(): void {
    let index = this.tipIndex;
    while (index + 1 < this.tips.length && this.player.x >= this.tips[index + 1].x) index += 1;
    if (index === this.tipIndex) return;
    this.tipIndex = index;
    const tip = this.currentTip();
    if (tip) bus.emit('tutorial:tip', tip);
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    this.camSnap = true;
    this.events.on(Phaser.Scenes.Events.PRE_RENDER, this.followCamera, this);
    this.events.once('shutdown', () => this.events.off(Phaser.Scenes.Events.PRE_RENDER, this.followCamera, this));
    this.cameras.main.fadeIn(220, 0, 0, 0);
  }

  /**
   * Our own follow camera (deadzone + smoothing + level bounds). Phaser's
   * built-in follow assumes a centred camera origin, but the zoomed cameras
   * here use a top-left origin so HUD and parallax layers stay exact.
   */
  private followCamera(): void {
    const cam = this.cameras.main;
    const w = GAME.WIDTH;
    const h = GAME.HEIGHT;
    const { x: px, y: py } = this.player;
    if (this.camSnap) {
      this.camX = px - w / 2;
      this.camY = py - h / 2;
      this.camSnap = false;
    } else {
      // Frame-rate independent: the same feel at 60, 120 or 144 Hz.
      const k = 1 - Math.pow(1 - CAMERA_LERP, this.game.loop.delta / 16.67);
      const cx = this.camX + w / 2;
      const cy = this.camY + h / 2;
      const dx = px < cx - DEAD_X ? px - (cx - DEAD_X) : px > cx + DEAD_X ? px - (cx + DEAD_X) : 0;
      const dy = py < cy - DEAD_Y ? py - (cy - DEAD_Y) : py > cy + DEAD_Y ? py - (cy + DEAD_Y) : 0;
      this.camX += dx * k;
      this.camY += dy * k;
    }
    this.camX = Phaser.Math.Clamp(this.camX, 0, Math.max(0, this.level.widthPx - w));
    this.camY = Phaser.Math.Clamp(this.camY, 0, Math.max(0, this.level.heightPx - h));
    // Snap to whole screen pixels so tiles never shimmer while scrolling.
    const z = cam.zoom;
    cam.setScroll(Math.round(this.camX * z) / z, Math.round(this.camY * z) / z);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    this.physics.add.collider(this.player, this.level.oneways);
    this.physics.add.collider(this.player, this.groups.platforms);

    // Phase tiles only block the player, and only in their own phase.
    if (this.level.hasPhase) {
      this.phaseColliders = {
        A: this.physics.add.collider(this.player, this.level.phaseA),
        B: this.physics.add.collider(this.player, this.level.phaseB),
      };
      this.phaseColliders.B.active = false;
    }

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    this.physics.add.collider(this.groups.enemies, this.groups.enemies);

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, () => {
      this.killPlayer();
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      (object as Npc).talk(this.time.now);
    });

    this.physics.add.overlap(this.player, this.groups.checkpoints, (_p, object) => {
      this.handleCheckpoint(object as Checkpoint);
    });

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown-ESC', () => this.pauseGame());
    this.input.keyboard?.on('keydown-P', () => this.pauseGame());
    this.input.keyboard?.on('keydown-R', () => {
      if (this.finished) return;
      gameState.restartLevel();
      this.scene.restart({ levelId: this.levelDef.id });
    });
    this.input.keyboard?.on('keydown-M', () => {
      const muted = toggleMute();
      bus.emit('toast', { text: muted ? 'Sound off (M)' : 'Sound on (M)' });
    });
    this.input.keyboard?.on('keydown-ENTER', () => this.skipTutorial());
    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
  }

  /* ------------------------------------------------------------- phase */

  private tryFlip(time: number): void {
    if (!this.level.hasPhase || time < this.nextFlipAt) return;
    this.nextFlipAt = time + FLIP_COOLDOWN_MS;

    const next = otherPhase(this.phase);
    const body = this.player.body;
    // Never let a block appear inside the player: refuse instead of clipping.
    const blocked = rectTouchesKind(
      (col, row) => this.level.kindAt(col, row),
      body,
      this.level.tileSize,
      phaseKind(next),
    );
    if (blocked) {
      sfx.denied();
      bus.emit('phase:denied', { phase: this.phase });
      return;
    }

    this.phase = next;
    if (this.phaseColliders) {
      this.phaseColliders.A.active = next === 'A';
      this.phaseColliders.B.active = next === 'B';
    }
    this.level.setPhase(next);
    sfx.phase(next);
    bus.emit('phase:changed', { phase: next });
  }

  /* ------------------------------------------------------- interaction */

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    gameState.consume(coin.name);
    gameState.addCoin();
    sfx.coin();
    this.burst(coin.x, coin.y, 0xffd166, 6);
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive || enemy.body.checkCollision.none) return;

    const player = this.player;
    const stomping = player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;

    if (stomping) {
      enemy.kill();
      gameState.consume(enemy.name);
      player.bounce();
      gameState.addScore(enemy.points);
      sfx.stomp();
      this.burst(enemy.x, enemy.y, 0x9a6cff, 8);
      this.shake(70, 0.0035);
      this.hitstop(HITSTOP_MS);
      return;
    }

    if (!player.hurt(enemy.x, this.time.now)) return;
    sfx.hurt();
    this.burst(player.x, player.y, 0xff6b6b, 5);
    if (!this.isTutorial && !gameState.loseLife()) this.gameOver();
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    sfx.spring();
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 6);
  }

  private handleCheckpoint(checkpoint: Checkpoint): void {
    if (checkpoint.lit || this.dying) return;
    if (!gameState.setCheckpoint(checkpoint.spawnX, checkpoint.spawnY)) return;
    this.groups.checkpoints.getChildren().forEach((child) => {
      const other = child as Checkpoint;
      if (other !== checkpoint && other.lit) {
        other.lit = false;
        other.setFrame(0);
      }
    });
    checkpoint.light();
    sfx.checkpoint();
    this.burst(checkpoint.x, checkpoint.y - 40, 0x7ef2d0, 10);
    bus.emit('toast', { text: 'Checkpoint saved' });
  }

  /* ------------------------------------------------------------- state */

  private killPlayer(): void {
    if (this.dying || this.finished) return;
    this.dying = true;

    this.player.kill();
    sfx.die();
    gameState.addDeath();
    const alive = this.isTutorial || gameState.loseLife();
    this.shake(140, 0.009);

    this.time.delayedCall(780, () => {
      if (alive) {
        gameState.respawn();
        this.scene.restart({ levelId: this.levelDef.id });
      } else {
        this.gameOver();
      }
    });
  }

  private gameOver(): void {
    if (this.finished) return;
    this.time.delayedCall(120, () => this.finishRun('gameover'));
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;

    if (!this.isTutorial) {
      save.recordBest(this.levelDef.id, {
        coins: gameState.levelCoins,
        score: gameState.score,
        // A best time only counts at normal speed; 1.25x would make it cheaper.
        timeMs: settings.speed === 1 ? Math.round(gameState.elapsedMs) : undefined,
      });
      const next = nextLevel(this.levelDef.id);
      if (next) save.unlock(next.id);
    }

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });

    sfx.win();
    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 18);
    if (!REDUCED_MOTION && settings.graphics !== 'low') this.cameras.main.flash(180, 255, 255, 255);

    this.time.delayedCall(550, () => this.finishRun('complete'));
  }

  private finishRun(outcome: RunResult['outcome']): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      coins: gameState.coins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
      timeMs: gameState.elapsedMs,
      deaths: gameState.deaths,
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  private pauseGame(): void {
    if (this.finished || this.dying || !this.scene.isActive()) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      if (prev) {
        prev.x = platform.x;
        prev.y = platform.y;
      } else {
        this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      }
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  private landingDust(): void {
    const body = this.player.body;
    if (!body.blocked.down) {
      this.lastFallSpeed = body.velocity.y;
      return;
    }
    if (this.lastFallSpeed > DUST_FALL_SPEED) {
      this.burst(this.player.x, body.bottom - 2, 0xdbe7ff, 4);
    }
    this.lastFallSpeed = 0;
  }

  private burst(x: number, y: number, tint: number, quantity: number): void {
    const count = Math.round(quantity * particleScale());
    if (count === 0) return;
    this.fx.particleTint = tint;
    this.fx.explode(count, x, y);
  }

  private shake(duration: number, intensity: number): void {
    if (!REDUCED_MOTION && settings.graphics !== 'low') this.cameras.main.shake(duration, intensity);
  }

  private hitstop(ms: number): void {
    const world = this.physics.world;
    world.pause();
    // The world is rebuilt on scene restart, so a pending resume can never leak.
    this.time.delayedCall(ms, () => world.resume());
  }
}
