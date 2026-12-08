import { bus } from '@/core/EventBus';
import { difficultyRules } from '@/systems/Settings';

/** Progress that a death must roll back to. */
interface Snapshot {
  coins: number;
  score: number;
  levelCoins: number;
  consumed: string[];
}

/** A respawn point, in world pixels (tile centre). */
export interface CheckpointPos {
  x: number;
  y: number;
}

/**
 * Run state that must survive a scene restart: lives, coins, score.
 *
 * Kept as a module singleton on purpose — restarting the GameScene (death,
 * retry) should not wipe the run.
 *
 * Deaths roll progress back to a snapshot (level entry or last checkpoint),
 * so coins and enemies that respawn cannot be farmed for score.
 */
class GameState {
  lives = 3;
  /** Hearts at the start of this run (set by difficulty). */
  maxLives = 3;
  /** Coins collected across the whole run (shown in the HUD). */
  coins = 0;
  score = 0;
  /** Coins collected in the current level (saved as the level best). */
  levelCoins = 0;
  currentLevelId = '';
  /** Deaths in the current level attempt. */
  deaths = 0;
  /** Time spent in the current level attempt, ms. Survives respawns. */
  elapsedMs = 0;
  checkpoint: CheckpointPos | null = null;

  /** Spawn ids (`type@x,y`) of coins collected / enemies defeated. */
  private consumed = new Set<string>();
  private entrySnap: Snapshot | null = null;
  private checkpointSnap: Snapshot | null = null;

  startRun(levelId: string): void {
    this.maxLives = difficultyRules().lives;
    this.lives = this.maxLives;
    this.coins = 0;
    this.score = 0;
    this.startLevel(levelId);
  }

  /** Entering a new level keeps lives/score, resets per-level state. */
  startLevel(levelId: string): void {
    this.currentLevelId = levelId;
    this.levelCoins = 0;
    this.deaths = 0;
    this.elapsedMs = 0;
    this.consumed.clear();
    this.checkpoint = null;
    this.checkpointSnap = null;
    this.entrySnap = this.snapshot();
  }

  /** After a death: back to the last checkpoint (or level start). */
  respawn(): void {
    const snap = this.checkpointSnap ?? this.entrySnap;
    if (snap) this.restore(snap);
  }

  /** Full restart (R / pause menu): forget the checkpoint, timer and deaths. */
  restartLevel(): void {
    if (this.entrySnap) this.restore(this.entrySnap);
    this.checkpoint = null;
    this.checkpointSnap = null;
    this.deaths = 0;
    this.elapsedMs = 0;
  }

  /** Returns false when this checkpoint is already the active one. */
  setCheckpoint(x: number, y: number): boolean {
    if (this.checkpoint && this.checkpoint.x === x && this.checkpoint.y === y) return false;
    this.checkpoint = { x, y };
    this.checkpointSnap = this.snapshot();
    return true;
  }

  isConsumed(spawnId: string): boolean {
    return this.consumed.has(spawnId);
  }

  consume(spawnId: string): void {
    if (spawnId) this.consumed.add(spawnId);
  }

  addCoin(): void {
    this.coins += 1;
    this.levelCoins += 1;
    this.addScore(10);
    bus.emit('coins:changed', { coins: this.coins });
  }

  addScore(points: number): void {
    this.score += points;
    bus.emit('score:changed', { score: this.score });
  }

  addDeath(): void {
    this.deaths += 1;
    bus.emit('deaths:changed', { deaths: this.deaths });
  }

  /** Returns true when the player still has lives left. */
  loseLife(): boolean {
    this.lives = Math.max(0, this.lives - 1);
    bus.emit('lives:changed', { lives: this.lives });
    return this.lives > 0;
  }

  reset(): void {
    this.maxLives = difficultyRules().lives;
    this.lives = this.maxLives;
    this.coins = 0;
    this.score = 0;
    this.levelCoins = 0;
    this.currentLevelId = '';
    this.deaths = 0;
    this.elapsedMs = 0;
    this.consumed.clear();
    this.checkpoint = null;
    this.entrySnap = null;
    this.checkpointSnap = null;
  }

  private snapshot(): Snapshot {
    return {
      coins: this.coins,
      score: this.score,
      levelCoins: this.levelCoins,
      consumed: [...this.consumed],
    };
  }

  private restore(snap: Snapshot): void {
    this.coins = snap.coins;
    this.score = snap.score;
    this.levelCoins = snap.levelCoins;
    this.consumed = new Set(snap.consumed);
    bus.emit('coins:changed', { coins: this.coins });
    bus.emit('score:changed', { score: this.score });
  }
}

export { GameState };
export const gameState = new GameState();
