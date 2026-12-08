import Phaser from 'phaser';
// Side-effect import: registers every entity type used by level JSON.
import '@/content';
import '@/core/keyboardFix';

import { GAME } from '@/config/game';
import { installViewport } from '@/core/viewport';
import { settings } from '@/systems/Settings';
import { fitWidth, fitZoom, view } from '@/utils/viewportMath';
import { TUNING } from '@/config/physics';
import { BootScene, PreloadScene, TitleScene } from '@/scenes/BootScene';
import { GameScene } from '@/scenes/GameScene';
import { HudScene } from '@/scenes/HudScene';
import { LevelSelectScene } from '@/scenes/LevelSelectScene';
import { PauseScene } from '@/scenes/PauseScene';
import { ResultScene } from '@/scenes/ResultScene';
import { SettingsScene } from '@/scenes/SettingsScene';
import { StatsScene } from '@/scenes/StatsScene';
import { LeaderboardScene } from '@/scenes/LeaderboardScene';
import { initOnline } from '@/online';

// Size the game for this screen before anything is laid out.
GAME.WIDTH = fitWidth(window.innerWidth, window.innerHeight);
view.zoom = fitZoom(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1, GAME.WIDTH, settings.graphics);

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  width: Math.round(GAME.WIDTH * view.zoom),
  height: Math.round(GAME.HEIGHT * view.zoom),
  backgroundColor: '#0d1117',
  pixelArt: true,
  // Smooth edges on shapes; sprites stay pixel-crisp through pixelArt.
  antialiasGL: true,
  input: {
    // Run + jump + flip at once on a phone needs three fingers, plus one spare.
    activePointers: 4,
    // Stop arrows and Space from scrolling the page. Phaser does this after it
    // has read the key, so scenes still see every key.
    keyboard: { capture: [32, 37, 38, 39, 40] },
  },
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: TUNING.gravity },
      // Flip this to true to see every collision body. Very useful.
      debug: false,
    },
  },
  scene: [
    BootScene,
    PreloadScene,
    TitleScene,
    LevelSelectScene,
    GameScene,
    HudScene,
    PauseScene,
    ResultScene,
    SettingsScene,
    StatsScene,
    LeaderboardScene,
  ],
};

const game = new Phaser.Game(config);

declare global {
  interface Window {
    /** Exposed for Playwright and for poking at the game in devtools. */
    __DECODIFY__?: Phaser.Game;
  }
}

window.__DECODIFY__ = game;
game.events.once(Phaser.Core.Events.READY, () => installViewport(game, () => settings.graphics));
initOnline();

export default game;
