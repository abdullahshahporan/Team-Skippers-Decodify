# Decodify: Phase Shift

Team Skippers' entry for the **Decode December: Online Preliminary Hackathon**. Built on the Decodify starter (Phaser 3, TypeScript and Vite).

Beyond the starter's meadow lies **Static Signal**, a world that exists on two frequencies at once. Press **X** to choose which one is real: cyan blocks (phase A) or magenta blocks (phase B). The other colour turns into a dashed ghost you can walk through. Every new level, enemy and puzzle is built on this one idea.

- [Quick start](#quick-start)
- [Change summary](#change-summary)
  - [1. Levels](#1-levels)
  - [2. Mechanics](#2-mechanics)
  - [3. New controls](#3-new-controls)
  - [4. Asset credits](#4-asset-credits)
  - [5. Offline AI behaviour](#5-offline-ai-behaviour)
- [Settings, tutorial and mobile](#settings-tutorial-and-mobile)
- [Polish](#polish)
- [Project structure](#project-structure)
- [Scripts and testing](#scripts-and-testing)
- [Note for judges](#note-for-judges)

## Quick start

You need **Node 22.12+ LTS** (`node -v` to check).

```bash
npm install
npm run dev
```

Open the URL it prints. On Windows PowerShell, if `npm` fails with a script execution policy error, use `npm.cmd` instead (or use Command Prompt or Git Bash).

No API key is needed. The game boots and can be finished from start to end with AI switched off.

## Change summary

### 1. Levels

| Level | Name | What it teaches |
| :--- | :--- | :--- |
| Tutorial | Boot Sequence | A short playable walkthrough: move, jump, coins, spikes, stomping, checkpoints and both phase flips. Deaths cost no hearts. |
| 1-1 | First Steps | Starter level (unchanged). |
| 1-2 | The Toolkit | Starter level (unchanged). Now leads into World 2. |
| **2-1** | **Handshake** | Flipping, taught without text: a cyan wall, a magenta bridge, cyan stairs, a gap you can only cross by flipping in mid-air, and a two-door finale (one door per colour). 2 checkpoints. |
| **2-2** | **Packet Loss** | Wisps (enemies that exist in one colour only), a vertical climb on alternating phase ledges, a moving-platform ride between two wisps, and a gate guarded by a wisp. 3 checkpoints. |

World 2 uses a new `glitch` theme. All levels are plain JSON in `src/levels/` and pass `npm run validate`.

### 2. Mechanics

- **Phase Shift** (`phaseA` / `phaseB` tile kinds): only the active phase collides. Each phase is merged into row-run bodies like normal solids, so a flip just toggles two colliders and costs nothing per frame.
- **Anti-embed rule:** a flip that would put a block inside the player is refused, with a "denied" buzz and a HUD shake. You can never get stuck in a wall (`src/utils/phase.ts`).
- **Wisp** (`enemy.wisp`): a flying noise enemy on a fixed sine path, bound to one phase. In the other phase it is a harmless ghost. In its own phase it hurts, and you can stomp it.
- **Checkpoint** (`checkpoint`): a beacon you touch to save your respawn point.
- **Fair respawn** (this also fixes a starter bug): in the starter, coins came back after a death but their score stayed, so you could farm points by dying. Now a death rolls coins, score and defeated enemies back to the last checkpoint.
- **Oracle** (`npc.oracle`): an NPC whose lines react to how you play: a greeting, encouragement after deaths, and a real hint after 3 deaths.
- **Parity** (`npc.keeper`): a lore NPC at the 2-1 finale.
- **Difficulty and game speed** settings change hearts, enemy speed and time scale (see [Settings](#settings-tutorial-and-mobile)).

### 3. New controls

New keys are in **bold**. The starter keys still work.

| Action | Keys |
| :--- | :--- |
| Move | `A` / `D` or Left / Right |
| Jump | `Space`, `W`, `Z` or Up |
| **Flip phase (cyan / magenta)** | **`X` or `K`** |
| **Mute / unmute sound** | **`M`** |
| **Show the controls card again** | **`H`** |
| **Performance stats on / off** | **`F3`** |
| **Settings** | **`S`** on Title, Level Select or Pause |
| **Tutorial** | **`T`** on Title (`Enter` skips it) |
| **Fullscreen** | **`F`** in Settings |
| **Pause menu navigation** | **Up / Down to choose, `Enter` to confirm** |
| Pause | `Esc` or `P` |
| Restart level | `R` |
| Unlock all levels (Level Select) | `U` |
| Tuning panel | `~` (backtick) |
| Erase saved progress | `R` twice on the Title screen |

**Touch:** left and right pads (you can slide your thumb between them), a jump button, an `X` flip button in phase levels, and a pause button at the top. Multi-touch works, so you can run, jump and flip at the same time.

### 4. Asset credits

- **Art:** all drawn in code by the team (`src/core/textures.ts`), on top of the starter's procedural art.
- **Sound:** all synthesized at runtime with WebAudio (`src/core/sfx.ts`). No audio files.
- **Fonts:** the browser's default monospace font. No font files.
- **Engine and tools:** [Phaser 3](https://phaser.io) (MIT), Vite, TypeScript, Vitest and Playwright.

No third-party art, sprites, fonts or audio files are used.

### 5. Offline AI behaviour

The Oracle NPC (in 2-1 and 2-2) is the optional AI feature. It is built so that **the game never depends on AI**.

1. The Oracle always loads its **authored lines** from the level JSON first.
2. Only if an AI gateway is set up (`VITE_AI_API_KEY` in `.env.local`, see [docs/AI.md](docs/AI.md)) does it ask the model, in the background, for 3 short lines based on the level, deaths and coins.
3. **The model only changes the wording.** For hints, the authored hint is sent as ground truth, and the model may only rephrase it.
4. The request never blocks the game loop. It times out after 10 s, and replies are cleaned up (at most 3 plain lines, 72 characters each).
5. After a failure, it waits 30 s before trying again. Good replies are cached per level and death count.
6. **With no key, the game makes no network request at all.** The label reads `Oracle (offline)` and the authored lines are used. With AI working, it reads `Oracle (AI)`.

**How to verify the fallback** (press `U` on Level Select, open 2-1 and walk to the Oracle):

| Test | Open | Expected |
| :--- | :--- | :--- |
| AI on | `http://localhost:5173/` with a key in `.env.local` | `Oracle (AI)`, one `/llm/v1/chat/completions` request in the Network tab |
| AI forced off | `http://localhost:5173/?ai=off` | `Oracle (offline)`, authored lines, **no** AI request |
| No key at all | `http://localhost:5173/` with no `.env.local` | `Oracle (offline)`, **no** AI request |
| Gateway down | key set, but the network is off (DevTools: Offline) | `Oracle (offline)` within 10 s, the game keeps running, no retry for 30 s |

`tests/unit/oracle.test.ts` also tests the fallback, sanitising and backoff without any network.

## Settings, tutorial and mobile

- **Settings** (Title, Level Select or Pause, or press `S`), saved in the browser:
  - Difficulty: Easy (5 hearts, slower enemies), Normal (3 hearts) or Hard (2 hearts, faster enemies).
  - Game speed: 0.75x, 1x or 1.25x. Physics still steps once per frame, so motion stays smooth. Best times only save at 1x.
  - Control sensitivity: how quickly the hero reaches full speed.
  - Graphics: Low, Medium or High. Sets render resolution, particles, screen shake, flashes and background layers.
  - Performance stats, sound, touch controls (Auto / On / Off) and fullscreen.
- **Tutorial** button on the Title screen. A new player sees the Title screen first, and the tutorial is there for anyone who wants it.
- **How to play card:** keycaps slide in at the top right for 5 seconds when a level starts. `H` shows it again.
- **Performance stats** (`F3`): a small box at the top left with FPS, frame time and a graph. Its ▼ arrow opens physics counts, player state and a live event and error log. If a level runs below 40 FPS for a while, the game suggests Graphics: Low.
- **Fills any screen:** the view widens to fit wide monitors and phones (no black side bars), and draws at the screen's real resolution, so text stays sharp.
- **Mobile:** touch controls, a "turn your phone sideways" screen in portrait, and fullscreen with a landscape lock where the browser allows it.
- **Auto-pause** when the tab loses focus, a call comes in, or the phone is turned to portrait.

## Polish

- Sound effects for jump, coin, stomp, spring, hurt, death, phase flip, denied, checkpoint and win. `M` mutes, and the choice is remembered.
- HUD with a phase badge, level timer, death counter and a soft colour pulse on each flip.
- 60 ms hitstop on stomps, landing dust, and one reused particle emitter (no new objects per hit).
- The Result screen shows time and deaths. The best time per level is saved and shown on Level Select.
- Follows the OS *reduce motion* setting (no camera shake or flash).

## Project structure

```text
src/
  main.ts                 Phaser config and scene list
  types.ts                shared data types and event names
  ai/                     AI client + Oracle (authored lines first, AI optional)
  config/                 game size, depth, physics tuning, themes
  content/                hero spec and custom entity registrations
  core/                   event bus, procedural art, sfx, viewport, keyboard fix
  data/legend.ts          map character -> tile kind rules
  entities/               Player, Walker, Wisp, Checkpoint, Npc, Coin, Goal, ...
  levels/                 worlds.ts, tutorial.json, world1/, world2/
  scenes/                 Boot, Title, LevelSelect, Game, HUD, Pause, Result, Settings, Stats
  systems/                input, save, run state, settings, level builder
  ui/                     Button, ControlsCard, TouchControls, TuningPanel
  utils/                  math, phase rules, viewport math, level validation
tests/
  unit/                   Vitest unit tests
  e2e/                    Playwright smoke test
scripts/                  level validator and submission check
docs/                     starter guides (AI, levels, tuning, assets, challenges)
```

## Scripts and testing

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Start the dev server with hot reload |
| `npm run check` | Name check, secret scan, `validate`, `typecheck`, `test` and `build` |
| `npm run build` | Type-check and build static files into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Run the unit tests |
| `npm run test:e2e` | Run the Playwright smoke test (`npx playwright install chromium` once) |
| `npm run validate` | Validate every level JSON |

`npm run check` passes with 55 unit tests. `vite.config.ts` sets `base: './'`, so `dist/` can be hosted on any static host. Never commit `.env.local`, and never deploy a build made while a key was set in it.

## Note for judges

- On Level Select, press **`U`** to unlock every level, so you can jump straight to 2-1 and 2-2.
- The game runs fully offline. AI is an optional extra (see [Offline AI behaviour](#5-offline-ai-behaviour)).
- The starter's rules and challenge list are in [docs/CHALLENGES.md](docs/CHALLENGES.md) and [docs/Decodify_Problem_Statement.pdf](docs/Decodify_Problem_Statement.pdf).
