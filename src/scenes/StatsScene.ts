import Phaser from 'phaser';
import pkg from '../../package.json';
import { GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import type { GameScene } from '@/scenes/GameScene';
import { levelUsesPhase } from '@/data/legend';
import { setSetting, settings } from '@/systems/Settings';

/** Frame-time samples kept for the graph and min/worst (about 2 s at 60 fps). */
const SAMPLES = 120;
const LOG_LINES = 2;
/** Text refresh rate. Frames are sampled every frame; text only needs 4 Hz. */
const TEXT_EVERY_MS = 250;
/** Suggest Low graphics after this many slow seconds in a row. */
const SLOW_FPS = 40;
const SLOW_SECONDS = 4;

/** In menus: one line in the top-left corner, above every button. */
const COMPACT = { w: 172, h: 14, graphX: 108, graphW: 60 };
/** In a level: a small box at the top left, collapsed to FPS + graph until its arrow is tapped. */
const BOX = { x: 8, w: 156, headH: 30, footH: 16 };
/** Characters per line that fit the box at 10 px monospace. */
const LINE_CHARS = 23;
const STYLE = { fontFamily: GAME.MONO, fontSize: '10px', color: '#dbe7ff', lineSpacing: 2 };

/**
 * Performance overlay. F3 (or Settings) shows and hides it.
 *
 * In a level it is a small box at the top left: FPS, frame time and a
 * frame-time graph. Its arrow expands it with physics counts, the player state
 * and a log of game events and runtime errors. Menus get a one-line counter in
 * the corner instead, so it never sits on top of buttons.
 *
 * Always running. Hidden, it only records frame times so it can suggest Low
 * graphics when a device struggles.
 */
export class StatsScene extends Phaser.Scene {
  private compact!: Phaser.GameObjects.Container;
  private compactText!: Phaser.GameObjects.Text;
  private compactGraph!: Phaser.GameObjects.Graphics;
  private box!: Phaser.GameObjects.Container;
  private boxBg!: Phaser.GameObjects.Rectangle;
  private head!: Phaser.GameObjects.Text;
  private details!: Phaser.GameObjects.Text;
  private boxGraph!: Phaser.GameObjects.Graphics;
  private toggle!: Phaser.GameObjects.Text;
  private expanded = false;
  private frames: number[] = [];
  private log: string[] = [];
  private nextTextAt = 0;
  private slowSeconds = 0;
  private secondStart = 0;
  private secondFrames = 0;
  private warned = false;

  constructor() {
    super(SCENES.STATS);
  }

  create(): void {
    this.compactGraph = this.add.graphics();
    this.compactText = this.add.text(4, 1, '', STYLE);
    this.compact = this.add
      .container(2, 1, [
        this.add.rectangle(0, 0, COMPACT.w, COMPACT.h, 0x05080d, 0.65).setOrigin(0),
        this.compactGraph,
        this.compactText,
      ])
      .setVisible(false);

    this.boxBg = this.add.rectangle(0, 0, BOX.w, 10, 0x05080d, 0.75).setOrigin(0).setStrokeStyle(1, 0x3a465a);
    this.head = this.add.text(6, 3, '', STYLE);
    this.boxGraph = this.add.graphics();
    this.details = this.add.text(6, BOX.headH + 2, '', STYLE).setVisible(false);
    this.toggle = this.add
      .text(BOX.w / 2, 0, '', { ...STYLE, color: '#ffd166' })
      .setOrigin(0.5, 0)
      .setPadding(60, 2, 60, 2)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        this.expanded = !this.expanded;
        this.nextTextAt = 0;
      });
    this.box = this.add
      .container(BOX.x, 62, [this.boxBg, this.boxGraph, this.head, this.details, this.toggle])
      .setVisible(false);

    this.input.keyboard?.addCapture('F3');
    this.input.keyboard?.on('keydown-F3', () => setSetting('stats', settings.stats === 'on' ? 'off' : 'on'));

    const offAny = bus.onAny((event, payload) => {
      if (event === 'tutorial:tip') return;
      this.pushLog(`${String(event)} ${JSON.stringify(payload)}`);
    });
    const offSettings = bus.on('settings:changed', () => {
      this.nextTextAt = 0;
      if (settings.stats === 'off') {
        this.compact.setVisible(false);
        this.box.setVisible(false);
      }
    });
    const onError = (event: ErrorEvent) => this.pushLog(`ERROR ${event.message}`);
    const onRejection = (event: PromiseRejectionEvent) => this.pushLog(`ERROR ${String(event.reason)}`);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);

    this.events.once('shutdown', () => {
      offAny();
      offSettings();
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    });
  }

  override update(time: number, delta: number): void {
    this.frames.push(delta);
    if (this.frames.length > SAMPLES) this.frames.shift();
    this.watchForSlowDevice(time);

    if (settings.stats === 'off' || time < this.nextTextAt) return;
    this.nextTextAt = time + TEXT_EVERY_MS;
    // Scenes launched later (HUD, Pause) would otherwise draw over the overlay.
    this.scene.bringToTop();

    const inLevel = this.scene.isActive(SCENES.GAME);
    this.compact.setVisible(!inLevel);
    this.box.setVisible(inLevel);

    const avgMs = this.frames.reduce((a, b) => a + b, 0) / Math.max(this.frames.length, 1);
    const fps = Math.round(this.game.loop.actualFps).toString().padStart(3);
    if (inLevel) this.drawBox(fps, avgMs);
    else {
      this.drawGraph(this.compactGraph, COMPACT.graphX, 2, COMPACT.graphW, COMPACT.h - 4, 2);
      this.compactText.setText(`${fps} FPS ${avgMs.toFixed(1).padStart(4)} ms`);
    }
  }

  private drawBox(fps: string, avgMs: number): void {
    const game = this.scene.get(SCENES.GAME) as GameScene;
    // Under the HUD bar, or under the phase badge in levels that have one.
    this.box.setY(levelUsesPhase(game.levelDef) ? 96 : 62);

    const worstMs = Math.max(...this.frames, 0);
    this.head.setText(`FPS ${fps.trim()} ${avgMs.toFixed(1)}ms max ${Math.round(worstMs)}`);
    this.drawGraph(this.boxGraph, 6, 16, BOX.w - 12, 10, 2);

    const lines = this.expanded ? this.report(worstMs) : [];
    this.details.setVisible(this.expanded).setText(lines.join('\n'));
    // Measured, so the arrow always sits just under the text.
    const bodyH = this.expanded ? Math.ceil(this.details.height) + 2 : 0;
    this.toggle.setY(BOX.headH + bodyH).setText(this.expanded ? '▲ less' : '▼ more');
    this.boxBg.setSize(BOX.w, BOX.headH + bodyH + BOX.footH);
  }

  private pushLog(line: string): void {
    const t = (this.game.loop.time / 1000).toFixed(1);
    this.log.push(`${t}s ${line}`.slice(0, LINE_CHARS));
    if (this.log.length > LOG_LINES) this.log.shift();
  }

  private report(worstMs: number): string[] {
    const renderer = this.game.renderer.type === Phaser.WEBGL ? 'WebGL' : 'Canvas';
    const view = this.scale.displaySize;
    const dpr = Math.round(window.devicePixelRatio * 100) / 100;
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;

    const game = this.scene.get(SCENES.GAME) as GameScene;
    const world = game.physics.world;
    const body = game.player.body;

    return [
      `worst ${worstMs.toFixed(1)}ms dpr ${dpr}`,
      `${renderer} ${Math.round(view.width)}x${Math.round(view.height)}`,
      ...(memory ? [`heap ${Math.round(memory.usedJSHeapSize / 1048576)} MB  v${pkg.version}`] : [`v${pkg.version}`]),
      `bodies ${world.bodies.size}+${world.staticBodies.size} obj ${game.children.length}`,
      `pos ${Math.round(game.player.x)},${Math.round(game.player.y)}`,
      `vel ${Math.round(body.velocity.x)},${Math.round(body.velocity.y)} ${body.blocked.down ? 'ground' : 'air'}`,
      `phase ${game.phase}  tweens ${game.tweens.getTweens().length}`,
      `${settings.difficulty} ${settings.speed}x ${settings.graphics}`,
      ...this.log,
    ].map((line) => line.slice(0, LINE_CHARS));
  }

  /** Frame-time bars; the line marks 16.7 ms (60 fps). Red bars are dropped frames. */
  private drawGraph(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    step: number,
  ): void {
    g.clear();
    g.fillStyle(0x0b1220, 0.9).fillRect(x, y, w, h);
    const scale = h / 50;
    g.lineStyle(1, 0x7ef2d0, 0.35).lineBetween(x, y + h - 16.7 * scale, x + w, y + h - 16.7 * scale);
    const samples = this.frames.slice(-Math.floor(w / step));
    samples.forEach((ms, i) => {
      const bar = Math.min(ms, 50) * scale;
      const color = ms > 33 ? 0xff6b6b : ms > 20 ? 0xffd166 : 0x7ef2d0;
      g.fillStyle(color, 1).fillRect(x + i * step, y + h - bar, step, bar);
    });
  }

  /** One hint per session when a level keeps running below SLOW_FPS. */
  private watchForSlowDevice(time: number): void {
    if (this.warned || settings.graphics === 'low' || !this.scene.isActive(SCENES.GAME)) {
      this.secondStart = time;
      this.secondFrames = 0;
      this.slowSeconds = 0;
      return;
    }
    this.secondFrames += 1;
    if (time - this.secondStart < 1000) return;
    const fps = (this.secondFrames * 1000) / (time - this.secondStart);
    this.slowSeconds = fps < SLOW_FPS ? this.slowSeconds + 1 : 0;
    this.secondStart = time;
    this.secondFrames = 0;
    if (this.slowSeconds >= SLOW_SECONDS) {
      this.warned = true;
      bus.emit('toast', { text: 'Low frame rate. Try Graphics: Low in Settings (pause menu).' });
    }
  }
}
