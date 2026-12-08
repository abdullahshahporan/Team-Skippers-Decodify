import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { fitWidth, fitZoom, view, type Quality } from '@/utils/viewportMath';

/**
 * Fill the screen, render sharp.
 *
 * Layout and physics keep a fixed 540 px tall coordinate space. Two things
 * adapt to the device:
 *   - GAME.WIDTH: the logical width follows the screen's aspect ratio (960 to
 *     1280), so wide screens get more world instead of black side bars.
 *   - zoom: the canvas is rendered at the screen's real pixel size (capped by
 *     the Graphics setting) and every camera zooms by the same factor, so text
 *     and shapes are crisp instead of a stretched 960x540 picture.
 */

export { view };

/** Point a scene's camera at the logical space: origin top-left, zoomed to the canvas. */
export function fitCamera(scene: Phaser.Scene): void {
  scene.cameras.main
    .setSize(GAME.WIDTH * view.zoom, GAME.HEIGHT * view.zoom)
    .setOrigin(0, 0)
    .setZoom(view.zoom);
}

function eachText(list: Phaser.GameObjects.GameObject[], fn: (text: Phaser.GameObjects.Text) => void): void {
  for (const object of list) {
    if (object instanceof Phaser.GameObjects.Text) fn(object);
    else if (object instanceof Phaser.GameObjects.Container) eachText(object.list, fn);
  }
}

/** Scenes that are on screen right now (running or paused under an overlay). */
function visibleScenes(game: Phaser.Game): Phaser.Scene[] {
  return game.scene.scenes.filter((scene) => scene.sys.isActive() || scene.sys.isPaused());
}

/**
 * Recompute size and zoom and apply them to every scene on screen.
 * Width changes re-lay out menus and the HUD by restarting them (a paused one
 * is paused again); the level itself is never restarted.
 */
export function applyViewport(game: Phaser.Game, quality: Quality): void {
  const width = fitWidth(window.innerWidth, window.innerHeight);
  const zoom = fitZoom(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1, width, quality);
  const widthChanged = width !== GAME.WIDTH;
  if (!widthChanged && zoom === view.zoom) return;

  GAME.WIDTH = width;
  view.zoom = zoom;
  game.scale.setGameSize(Math.round(width * zoom), Math.round(GAME.HEIGHT * zoom));

  for (const scene of visibleScenes(game)) {
    fitCamera(scene);
    eachText(scene.children.list, (text) => text.setResolution(zoom));
    if (!widthChanged || scene.scene.key === SCENES.GAME || scene.scene.key === SCENES.STATS) continue;
    const paused = scene.sys.isPaused();
    if (paused) scene.sys.events.once(Phaser.Scenes.Events.CREATE, () => scene.scene.pause());
    scene.scene.restart(scene.sys.settings.data);
  }
}

/**
 * Wire it up once: initial size, every scene's camera on create, sharp text,
 * and refits on resize, rotation and fullscreen.
 */
export function installViewport(game: Phaser.Game, quality: () => Quality): void {
  // Every Text is rendered at the current zoom, so it is drawn at screen resolution.
  const factory = Phaser.GameObjects.GameObjectFactory.prototype;
  const makeText = factory.text;
  factory.text = function (x, y, text, style) {
    return makeText.call(this, x, y, text, { resolution: view.zoom, ...style });
  };

  for (const scene of game.scene.scenes) {
    scene.sys.events.on(Phaser.Scenes.Events.CREATE, () => fitCamera(scene));
  }

  let timer = 0;
  const refit = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => applyViewport(game, quality()), 120);
  };
  window.addEventListener('resize', refit);
  window.addEventListener('orientationchange', refit);
  document.addEventListener('fullscreenchange', refit);
  bus.on('settings:changed', ({ key }) => {
    if (key === 'graphics' || key === 'all') applyViewport(game, quality());
  });
}
