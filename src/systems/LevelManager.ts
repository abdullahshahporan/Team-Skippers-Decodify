import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createEntity } from '@/core/Registry';
import { TEX } from '@/core/textures';
import { levelHeight, levelWidth, kindForChar } from '@/data/legend';
import { Spring } from '@/entities/Spring';
import { Spikes } from '@/entities/Spikes';
import { gameState } from '@/systems/GameState';
import { tileCenter } from '@/utils/math';
import type { GameScene } from '@/scenes/GameScene';
import type { Goal } from '@/entities/Goal';
import type { LevelDef, Phase, TileKind } from '@/types';

/**
 * Turns a level definition into a playable world.
 *
 * Responsibilities:
 *  - draw tiles
 *  - build *merged* static bodies for solid and one-way runs
 *  - place objects through the entity registry
 *  - answer `isSolidAt()` for enemies and other systems
 *  - own the two phase layers (cyan A / magenta B) and swap their art
 *
 * It knows nothing about the player, HUD, or scoring.
 */
export class LevelManager {
  readonly tileSize: number;
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly widthPx: number;
  readonly heightPx: number;

  readonly solids: Phaser.Physics.Arcade.StaticGroup;
  readonly oneways: Phaser.Physics.Arcade.StaticGroup;
  /** Bodies for phase A / B tiles. GameScene toggles their colliders, never the bodies. */
  readonly phaseA: Phaser.Physics.Arcade.StaticGroup;
  readonly phaseB: Phaser.Physics.Arcade.StaticGroup;

  goal?: Goal;

  private solidGrid = new Set<string>();
  private phaseImagesA: Phaser.GameObjects.Image[] = [];
  private phaseImagesB: Phaser.GameObjects.Image[] = [];
  private spawned: Phaser.GameObjects.GameObject[] = [];

  constructor(
    private scene: GameScene,
    private def: LevelDef,
  ) {
    this.tileSize = def.tileSize ?? GAME.TILE_SIZE;
    this.widthTiles = levelWidth(def);
    this.heightTiles = levelHeight(def);
    this.widthPx = this.widthTiles * this.tileSize;
    this.heightPx = this.heightTiles * this.tileSize;

    this.solids = scene.physics.add.staticGroup();
    this.oneways = scene.physics.add.staticGroup();
    this.phaseA = scene.physics.add.staticGroup();
    this.phaseB = scene.physics.add.staticGroup();
  }

  /** True when this level has any phase tiles. */
  get hasPhase(): boolean {
    return this.phaseImagesA.length > 0 || this.phaseImagesB.length > 0;
  }

  /** Swap phase art: the active phase draws solid, the other as a ghost outline. */
  setPhase(phase: Phase): void {
    const aKey = phase === 'A' ? TEX.phaseA : TEX.phaseAGhost;
    const bKey = phase === 'B' ? TEX.phaseB : TEX.phaseBGhost;
    for (const image of this.phaseImagesA) image.setTexture(aKey);
    for (const image of this.phaseImagesB) image.setTexture(bKey);
  }

  build(): void {
    this.buildTiles();
    this.buildBodies();
    this.spawnObjects();

    this.scene.physics.world.setBounds(0, 0, this.widthPx, this.heightPx);
  }

  /** Tile coordinates -> centre of that tile, in pixels. */
  tileToWorld(tx: number, ty: number): { x: number; y: number } {
    return { x: tileCenter(tx, this.tileSize), y: tileCenter(ty, this.tileSize) };
  }

  /** Is the tile under this world position solid? Used for ledge detection. */
  isSolidAt(px: number, py: number): boolean {
    const col = Math.floor(px / this.tileSize);
    const row = Math.floor(py / this.tileSize);
    return this.solidGrid.has(`${col},${row}`);
  }

  /** Tile kind at a tile coordinate, or null for empty / out of bounds. */
  kindAt(x: number, y: number): TileKind | null {
    const row = this.def.map[y];
    if (!row) return null;
    const char = row[x] ?? '.';
    return kindForChar(this.def, char);
  }

  private buildTiles(): void {
    const tint = resolveTheme(this.def.theme).tileTint;
    for (let y = 0; y < this.heightTiles; y++) {
      for (let x = 0; x < this.widthTiles; x++) {
        const kind = this.kindAt(x, y);
        if (!kind) continue;

        const px = tileCenter(x, this.tileSize);
        const py = tileCenter(y, this.tileSize);

        switch (kind) {
          case 'solid': {
            this.solidGrid.add(`${x},${y}`);
            const exposedTop = this.kindAt(x, y - 1) !== 'solid';
            const image = this.scene.add
              .image(px, py, exposedTop ? TEX.tileGrass : TEX.tileDirt)
              .setDepth(DEPTH.tiles);
            if (tint !== undefined) image.setTint(tint);
            break;
          }
          case 'oneway': {
            const image = this.scene.add.image(px, py, TEX.tileOneway).setDepth(DEPTH.oneway);
            if (tint !== undefined) image.setTint(tint);
            break;
          }
          // Levels always start in phase A.
          case 'phaseA':
            this.phaseImagesA.push(this.scene.add.image(px, py, TEX.phaseA).setDepth(DEPTH.tiles));
            break;
          case 'phaseB':
            this.phaseImagesB.push(
              this.scene.add.image(px, py, TEX.phaseBGhost).setDepth(DEPTH.tiles),
            );
            break;
          case 'spike':
            this.spawned.push(new Spikes(this.scene, px, py));
            break;
          case 'spring':
            this.spawned.push(new Spring(this.scene, px, py));
            break;
        }
      }
    }
  }

  /**
   * One body per contiguous run of tiles, not one per tile. Fewer bodies means
   * fewer collision checks and no "catching" on seams between tiles.
   */
  private buildBodies(): void {
    for (let y = 0; y < this.heightTiles; y++) {
      this.buildRunsInRow(y, 'solid', this.solids);
      this.buildRunsInRow(y, 'oneway', this.oneways, true);
      this.buildRunsInRow(y, 'phaseA', this.phaseA);
      this.buildRunsInRow(y, 'phaseB', this.phaseB);
    }
  }

  private buildRunsInRow(
    y: number,
    kind: TileKind,
    group: Phaser.Physics.Arcade.StaticGroup,
    oneWay = false,
  ): void {
    let runStart = -1;

    const close = (endExclusive: number) => {
      if (runStart < 0) return;
      const count = endExclusive - runStart;
      const width = count * this.tileSize;
      const cx = runStart * this.tileSize + width / 2;
      const cy = y * this.tileSize + this.tileSize / 2;

      const rect = this.scene.add.rectangle(cx, cy, width, this.tileSize, 0x000000, 0);
      this.scene.physics.add.existing(rect, true);
      const body = rect.body as Phaser.Physics.Arcade.StaticBody;
      if (oneWay) {
        // Only the top face collides: jump up through it, stand on top.
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
      }
      group.add(rect);
      runStart = -1;
    };

    for (let x = 0; x <= this.widthTiles; x++) {
      const matches = x < this.widthTiles && this.kindAt(x, y) === kind;
      if (matches && runStart < 0) runStart = x;
      if (!matches) close(x);
    }
  }

  private spawnObjects(): void {
    for (const spec of this.def.objects ?? []) {
      // Coins taken / enemies defeated before the last checkpoint stay gone.
      const spawnId = `${spec.type}@${spec.x},${spec.y}`;
      if (gameState.isConsumed(spawnId)) continue;

      const world = {
        ...spec,
        x: tileCenter(spec.x, this.tileSize),
        y: tileCenter(spec.y, this.tileSize),
      };

      const object = createEntity(this.scene, world);
      if (!object) continue;
      object.setName(spawnId);
      this.spawned.push(object);

      if (spec.type === 'goal') this.goal = object as Goal;
    }
  }
}
