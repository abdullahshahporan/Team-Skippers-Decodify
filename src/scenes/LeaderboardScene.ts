import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { account, loadOnline, onAccountChange, onlineEnabled, type Board } from '@/online';
import { Button } from '@/ui/Button';
import { openAuthForm } from '@/ui/AuthForm';

const ROW_Y = 176;
const ROW_H = 24;

/** Top 10 by best run score, plus the signed-in player's own rank. */
export class LeaderboardScene extends Phaser.Scene {
  private status!: Phaser.GameObjects.Text;
  private who!: Phaser.GameObjects.Text;
  private accountButton!: Button;
  private rows: Phaser.GameObjects.GameObject[] = [];
  /** Bumped on every load and on shutdown, so a late reply never draws on a dead scene. */
  private token = 0;
  private busy = false;

  constructor() {
    super(SCENES.LEADERBOARD);
  }

  create(): void {
    createBackground(this, resolveTheme('glitch'), GAME.WIDTH);
    const cx = GAME.WIDTH / 2;
    const text = (x: number, y: number, value: string, size: number, color = '#eaf3ff') =>
      this.add.text(x, y, value, { fontFamily: GAME.FONT, fontSize: `${size}px`, color }).setDepth(DEPTH.overlay);

    text(cx, 50, 'LEADERBOARD', 40, '#ffffff').setOrigin(0.5).setFontStyle('bold');
    text(cx, 90, 'Your best score in one run. Clear levels in a row to score more.', 15, '#c9d6e8').setOrigin(0.5);
    this.who = text(cx, 122, '', 16).setOrigin(0.5);
    this.status = text(cx, 290, '', 17, '#c9d6e8').setOrigin(0.5).setAlign('center');

    new Button(this, 78, 40, 'Back', { width: 120, height: 38, onClick: () => this.back() });
    this.accountButton = new Button(this, cx, 482, 'Sign in', { primary: true, width: 220, onClick: () => this.accountAction() });
    this.accountButton.setVisible(onlineEnabled());

    this.add
      .text(cx, GAME.HEIGHT - 14, 'A sign in / out     R refresh     ESC back', { fontFamily: GAME.MONO, fontSize: '12px', color: '#c9d6e8' })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ESC', () => this.back());
    this.input.keyboard?.on('keydown-BACKSPACE', () => this.back());
    this.input.keyboard?.on('keydown-A', () => this.accountAction());
    this.input.keyboard?.on('keydown-R', () => void this.refresh());

    const stop = onAccountChange(() => {
      this.showAccount();
      void this.refresh();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      stop();
      this.token += 1;
    });

    this.showAccount();
    void this.refresh();
  }

  private back(): void {
    this.scene.start(SCENES.TITLE);
  }

  private showAccount(): void {
    if (!onlineEnabled()) {
      this.who.setText('');
      return;
    }
    const me = account();
    this.who.setText(me ? `Signed in as ${me.name}. Your progress is saved.` : 'Sign in to save your progress and get a rank.');
    this.who.setColor(me ? '#b7f0c8' : '#ffd166');
    this.accountButton.setLabel(me ? 'Sign out' : 'Sign in / Sign up');
  }

  private async accountAction(): Promise<void> {
    if (!onlineEnabled() || this.busy) return;
    this.busy = true;
    try {
      if (account()) await (await loadOnline()).signOutUser();
      else await openAuthForm();
    } catch {
      this.status.setText('Could not reach the account service.\nCheck your internet and try again.');
    } finally {
      this.busy = false;
    }
  }

  private async refresh(): Promise<void> {
    if (!onlineEnabled()) {
      this.status.setText('Online accounts are not set up in this build.\nThe game itself works fully offline.');
      return;
    }
    const token = ++this.token;
    this.status.setText('Loading...');
    try {
      const firebase = await loadOnline();
      await firebase.ready();
      if (account()) await firebase.sync();
      const board = await firebase.leaderboard();
      if (token !== this.token) return;
      this.draw(board);
    } catch (error) {
      if (token !== this.token) return;
      console.warn('[online] leaderboard failed', error);
      this.clearRows();
      this.status.setText('Could not load the leaderboard.\nCheck your internet, then press R to try again.');
    }
  }

  private clearRows(): void {
    this.rows.forEach((row) => row.destroy());
    this.rows = [];
  }

  private draw(board: Board): void {
    this.clearRows();
    this.status.setText(board.top.length === 0 ? 'No scores yet. Finish a level to be the first!' : '');
    if (board.top.length === 0) return;

    const cx = GAME.WIDTH / 2;
    const me = account();
    const cell = (x: number, y: number, value: string, color: string, originX: number) => {
      const t = this.add
        .text(x, y, value, { fontFamily: GAME.MONO, fontSize: '17px', color })
        .setOrigin(originX, 0)
        .setDepth(DEPTH.overlay);
      this.rows.push(t);
    };

    cell(cx - 210, ROW_Y - 32, 'RANK', '#9fb4cc', 1);
    cell(cx - 170, ROW_Y - 32, 'NAME', '#9fb4cc', 0);
    cell(cx + 210, ROW_Y - 32, 'SCORE', '#9fb4cc', 1);

    // Equal scores share a rank.
    let rank = 0;
    board.top.forEach((row, i) => {
      if (i === 0 || row.score < board.top[i - 1].score) rank = i + 1;
      const mine = row.uid === me?.uid;
      const y = ROW_Y + i * ROW_H;
      if (mine) {
        this.rows.push(this.add.rectangle(cx, y + 10, 480, ROW_H, 0xffd166, 0.16).setDepth(DEPTH.overlay - 1));
      }
      const color = mine ? '#ffd166' : '#eaf3ff';
      cell(cx - 210, y, `#${rank}`, color, 1);
      cell(cx - 170, y, row.name, color, 0);
      cell(cx + 210, y, String(row.score), color, 1);
    });

    const y = ROW_Y + 10 * ROW_H + 8;
    const summary = board.me
      ? `You are #${board.me.rank} of ${board.total} players with ${board.me.score} points.`
      : `${board.total} players on the board.`;
    const line = this.add
      .text(cx, y, summary, { fontFamily: GAME.FONT, fontSize: '17px', color: board.me ? '#ffd166' : '#c9d6e8' })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);
    this.rows.push(line);
  }
}
