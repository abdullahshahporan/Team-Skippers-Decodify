import { beforeEach, describe, expect, it } from 'vitest';
import { GameState } from '@/systems/GameState';

describe('GameState checkpoints and respawn', () => {
  let state: GameState;

  beforeEach(() => {
    state = new GameState();
    state.startRun('2-1');
  });

  it('rolls coins, score and pickups back to level entry on death', () => {
    state.addCoin();
    state.consume('coin@5,14');
    state.respawn();
    expect(state.coins).toBe(0);
    expect(state.score).toBe(0);
    expect(state.levelCoins).toBe(0);
    expect(state.isConsumed('coin@5,14')).toBe(false);
  });

  it('cannot farm score by dying: respawn restores the checkpoint snapshot', () => {
    state.addCoin();
    state.consume('coin@5,14');
    expect(state.setCheckpoint(100, 200)).toBe(true);
    state.addCoin();
    state.consume('coin@9,14');
    state.addScore(150);

    state.respawn();
    expect(state.coins).toBe(1);
    expect(state.score).toBe(10);
    expect(state.isConsumed('coin@5,14')).toBe(true);
    expect(state.isConsumed('coin@9,14')).toBe(false);
    expect(state.checkpoint).toEqual({ x: 100, y: 200 });
  });

  it('keeps deaths and time across respawns, clears them on restart', () => {
    state.addDeath();
    state.elapsedMs = 5000;
    state.setCheckpoint(1, 2);
    state.respawn();
    expect(state.deaths).toBe(1);
    expect(state.elapsedMs).toBe(5000);

    state.restartLevel();
    expect(state.deaths).toBe(0);
    expect(state.elapsedMs).toBe(0);
    expect(state.checkpoint).toBeNull();
  });

  it('ignores re-touching the active checkpoint', () => {
    expect(state.setCheckpoint(1, 2)).toBe(true);
    expect(state.setCheckpoint(1, 2)).toBe(false);
  });

  it('a new level keeps run score but clears level state', () => {
    state.addCoin();
    state.setCheckpoint(1, 2);
    state.addDeath();
    state.startLevel('2-2');
    expect(state.coins).toBe(1);
    expect(state.checkpoint).toBeNull();
    expect(state.deaths).toBe(0);
    expect(state.levelCoins).toBe(0);
  });
});
