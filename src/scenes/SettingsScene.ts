import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { isMuted, toggleMute } from '@/core/sfx';
import { input } from '@/systems/InputManager';
import {
  cycleSetting,
  resetSettings,
  settings,
  type SettingKey,
} from '@/systems/Settings';
import { Button } from '@/ui/Button';

interface Row {
  label: string;
  note: string;
  value: () => string;
  change: (dir: 1 | -1) => void;
}

const title = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const onOff = (on: boolean): string => (on ? 'On' : 'Off');

function settingRow(key: SettingKey, label: string, note: string, show: () => string): Row {
  return { label, note, value: show, change: (dir) => cycleSetting(key, dir) };
}

const ROWS: Row[] = [
  settingRow(
    'difficulty',
    'Difficulty',
    'Easy: 5 hearts, slower enemies. Hard: 2 hearts, faster enemies. Hearts change on your next run.',
    () => title(settings.difficulty),
  ),
  settingRow(
    'speed',
    'Game speed',
    'Speed of the whole world. Lower gives more time to react. Best times only save at 1x.',
    () => `${settings.speed}x`,
  ),
  settingRow(
    'sensitivity',
    'Control sensitivity',
    'How fast the hero reaches full speed and turns around.',
    () => title(settings.sensitivity),
  ),
  settingRow(
    'graphics',
    'Graphics',
    'Low turns off particles, screen shake, flashes and background layers. Best for slow phones.',
    () => title(settings.graphics),
  ),
  settingRow(
    'stats',
    'Performance stats',
    'A small FPS box on the left. Its arrow opens physics counts and an event log. F3 shows or hides it.',
    () => title(settings.stats),
  ),
  {
    label: 'Sound',
    note: 'Sound effects. M also toggles sound during a level.',
    value: () => onOff(!isMuted()),
    change: () => toggleMute(),
  },
  settingRow(
    'touch',
    'Touch controls',
    'On-screen buttons. Auto shows them on phones and tablets.',
    () => title(settings.touch),
  ),
];

const ROW_TOP = 104;
const ROW_STEP = 44;

/**
 * Settings overlay. Opened from Title, Level Select and Pause; the caller is
 * paused underneath and resumed on close, so no key reaches both scenes.
 */
export class SettingsScene extends Phaser.Scene {
  private returnTo: string = SCENES.TITLE;
  private selected = 0;
  private bars: Phaser.GameObjects.Rectangle[] = [];
  private values: Phaser.GameObjects.Text[] = [];
  private note!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.SETTINGS);
  }

  create(data: { returnTo?: string }): void {
    this.returnTo = data.returnTo ?? SCENES.TITLE;
    this.selected = 0;
    this.bars = [];
    this.values = [];
    this.scene.bringToTop();

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x05080d, 0.96)
      .setOrigin(0)
      .setDepth(DEPTH.overlay - 1)
      // Swallow taps so nothing underneath reacts.
      .setInteractive();

    this.add
      .text(GAME.WIDTH / 2, 50, 'Settings', {
        fontFamily: GAME.FONT,
        fontSize: '36px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    ROWS.forEach((row, index) => this.createRow(row, index));

    this.note = this.add
      .text(GAME.WIDTH / 2, ROW_TOP + ROWS.length * ROW_STEP + 8, '', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        color: '#c9d6e8',
        align: 'center',
        wordWrap: { width: 640 },
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    this.createButtons();

    this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 18, '↑ ↓  choose     ← →  change     F  fullscreen     ESC  back', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const keys = this.input.keyboard;
    keys?.on('keydown-UP', () => this.select(this.selected - 1));
    keys?.on('keydown-W', () => this.select(this.selected - 1));
    keys?.on('keydown-DOWN', () => this.select(this.selected + 1));
    keys?.on('keydown-S', () => this.select(this.selected + 1));
    keys?.on('keydown-LEFT', () => this.change(-1));
    keys?.on('keydown-A', () => this.change(-1));
    keys?.on('keydown-RIGHT', () => this.change(1));
    keys?.on('keydown-D', () => this.change(1));
    keys?.on('keydown-ENTER', () => this.change(1));
    keys?.on('keydown-SPACE', () => this.change(1));
    keys?.on('keydown-F', () => this.toggleFullscreen());
    keys?.on('keydown-ESC', () => this.close());

    this.select(0);
  }

  private createRow(row: Row, index: number): void {
    const y = ROW_TOP + index * ROW_STEP;
    const bar = this.add
      .rectangle(GAME.WIDTH / 2, y, 660, 38, 0xffffff, 0)
      .setDepth(DEPTH.overlay)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.select(index));
    this.bars.push(bar);

    this.add
      .text(170, y, row.label, { fontFamily: GAME.FONT, fontSize: '18px', color: '#eaf3ff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.overlay);

    const arrow = (x: number, glyph: string, dir: 1 | -1) =>
      new Button(this, x, y, glyph, {
        width: 46,
        height: 32,
        onClick: () => {
          this.select(index);
          this.change(dir);
        },
      }).setDepth(DEPTH.overlay);
    arrow(560, '◀', -1);
    arrow(770, '▶', 1);

    const value = this.add
      .text(665, y, '', { fontFamily: GAME.FONT, fontSize: '18px', fontStyle: 'bold', color: '#ffd166' })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);
    this.values.push(value);
    this.refreshValue(index);
  }

  private createButtons(): void {
    const y = GAME.HEIGHT - 62;
    if (this.sys.game.device.fullscreen.available) {
      const full = new Button(this, 300, y, '', {
        width: 180,
        height: 40,
        trigger: 'up',
        onClick: () => this.toggleFullscreen(),
      }).setDepth(DEPTH.overlay);
      const label = () => full.setLabel(this.scale.isFullscreen ? 'Exit fullscreen' : 'Fullscreen');
      label();
      this.scale.on(Phaser.Scale.Events.ENTER_FULLSCREEN, label);
      this.scale.on(Phaser.Scale.Events.LEAVE_FULLSCREEN, label);
      this.events.once('shutdown', () => {
        this.scale.off(Phaser.Scale.Events.ENTER_FULLSCREEN, label);
        this.scale.off(Phaser.Scale.Events.LEAVE_FULLSCREEN, label);
      });
    }
    new Button(this, 480, y, 'Reset defaults', {
      width: 180,
      height: 40,
      onClick: () => {
        resetSettings();
        ROWS.forEach((_row, index) => this.refreshValue(index));
      },
    }).setDepth(DEPTH.overlay);
    new Button(this, 660, y, 'Back', {
      width: 180,
      height: 40,
      primary: true,
      onClick: () => this.close(),
    }).setDepth(DEPTH.overlay);
  }

  private select(index: number): void {
    this.selected = (index + ROWS.length) % ROWS.length;
    this.bars.forEach((bar, i) => {
      const active = i === this.selected;
      bar.setFillStyle(0xffffff, active ? 0.08 : 0);
      bar.setStrokeStyle(active ? 2 : 0, 0xffd166, active ? 0.7 : 0);
    });
    this.note.setText(ROWS[this.selected].note);
  }

  private change(dir: 1 | -1): void {
    ROWS[this.selected].change(dir);
    this.refreshValue(this.selected);
    const value = this.values[this.selected];
    this.tweens.killTweensOf(value);
    value.setScale(1);
    this.tweens.add({ targets: value, scale: 1.12, duration: 70, yoyo: true, ease: 'Sine.easeOut' });
  }

  private refreshValue(index: number): void {
    this.values[index]?.setText(ROWS[index].value());
  }

  private toggleFullscreen(): void {
    if (!this.sys.game.device.fullscreen.available) return;
    if (this.scale.isFullscreen) {
      this.scale.stopFullscreen();
      return;
    }
    this.scale.startFullscreen();
    // Phones: try to hold landscape while fullscreen. Unsupported browsers just say no.
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (to: string) => Promise<void>;
    };
    orientation?.lock?.('landscape').catch(() => undefined);
  }

  private close(): void {
    // Keys pressed in this menu must not leak into the game as a jump or flip.
    input.clearTransient();
    this.scene.resume(this.returnTo);
    this.scene.stop();
  }
}

/** Open Settings over `from`, pausing it until Settings closes. */
export function openSettings(from: Phaser.Scene): void {
  from.scene.pause();
  from.scene.launch(SCENES.SETTINGS, { returnTo: from.scene.key });
}
