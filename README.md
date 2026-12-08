# Decodify: Phase Shift

A 2D platformer game made by **Team Skippers** for the **Decode December Online Preliminary Hackathon**.

**Play it here: https://decodify-starter-team-skippers.vercel.app/**

Works on a computer (keyboard) and on a phone (touch). No download. An account is optional: you only need one to save progress online and get a rank on the leaderboard.

## The idea in one line

The world has two colours of blocks: **cyan** and **pink**. Only one colour is solid at a time. Press **X** to switch. The other colour becomes see-through, and you can walk through it.

So a wall can become a hole, and a hole can become a bridge. Every new level is built around this one trick.

## Contents

1. [Levels](#1-levels)
2. [Mechanics](#2-mechanics)
3. [New controls](#3-new-controls)
4. [Asset credits](#4-asset-credits)
5. [Offline AI behaviour](#5-offline-ai-behaviour)
6. [Other things we added](#6-other-things-we-added)
7. [Run it on your computer](#7-run-it-on-your-computer)
8. [For judges](#8-for-judges)

## 1. Levels

| Level | Name | What happens |
| :--- | :--- | :--- |
| Tutorial | Boot Sequence | A short practice level. Tips on screen show you every move. You do not lose hearts here. |
| 1-1 | First Steps | From the starter (not changed). |
| 1-2 | The Toolkit | From the starter (not changed). Now it leads to World 2. |
| **2-1** | **Handshake** | Learn to switch colours. A cyan wall, a pink bridge, a jump where you must switch in the air, and two doors at the end (one per colour). |
| **2-2** | **Packet Loss** | Harder. Flying enemies that live in one colour only, a climb up mixed-colour ledges, and a moving-platform ride. |

**2-1** and **2-2** are new. They have their own look (dark "glitch" theme) and checkpoints.

## 2. Mechanics

**New:**

- **Colour switch (Phase Shift):** press X to swap which colour is solid.
- **No getting stuck:** if switching would put a block inside you, the game says no (a buzz sound and a small shake). You can never get trapped in a wall.
- **Wisp (new enemy):** a flying enemy that belongs to one colour. In the other colour it is a harmless ghost. In its own colour it hurts you, but you can jump on it.
- **Checkpoint (new):** touch the beacon. When you die, you start again from there.
- **Oracle (new character):** a helper who talks to you. After you die 3 times, it gives you a real hint.
- **Parity:** a story character at the end of 2-1.

**Fixed:**

- **Fair restart:** in the starter, you could die on purpose to collect the same coins again and get free points. Now, when you die, coins and score go back to how they were at the last checkpoint.

## 3. New controls

New keys are in **bold**.

| What you want | Key |
| :--- | :--- |
| Move | `A` / `D` or Left / Right arrow |
| Jump (hold for a higher jump) | `Space`, `W`, `Z` or Up arrow |
| Drop down through a thin platform | `S` or Down arrow |
| **Switch colour** | **`X` or `K`** |
| **Sound on / off** | **`M`** |
| **Show the "How to play" box again** | **`H`** |
| **Show / hide the FPS box** | **`F3`** |
| **Open Settings** | **`S`** on the Title, Level Select or Pause screen |
| **Open the Leaderboard** | **`L`** on the Title or Results screen (`A` signs in or out there) |
| **Start the Tutorial** | **`T`** on the Title screen (`Enter` skips it) |
| **Full screen** | **`F`** in Settings |
| **Move in the Pause menu** | **Up / Down arrow, then `Enter`** |
| Pause | `Esc` or `P` |
| Restart the level | `R` |
| Unlock all levels | `U` on Level Select |

**On a phone:** turn the phone sideways. Use the left side of the screen to walk (you can slide your thumb), the big button to jump, the **X** button to switch colour, and the button at the top to pause. You can press several at once.

## 4. Asset credits

- **Pictures:** all drawn with code by the team (`src/core/textures.ts`), on top of the starter's code-drawn art.
- **Sounds:** all made with code while the game runs (`src/core/sfx.ts`). There are no sound files.
- **Font:** the browser's built-in font. No font files.
- **Tools:** [Phaser 3](https://phaser.io) game engine (MIT licence), Vite, TypeScript, Vitest and Playwright.

We did not use any art, sound or font made by someone else.

## 5. Offline AI behaviour

The **Oracle** character (in 2-1 and 2-2) can use AI to talk. But **the game never needs AI**. It works the same without it.

How it works, step by step:

1. The Oracle first shows lines **we wrote** (saved in the level file).
2. Only if an AI key is set up, it asks the AI to say the same thing in fresh words. This happens in the background, so the game never waits for it.
3. The AI can only **reword** our lines. It cannot invent new hints.
4. If the AI is slow (more than 10 seconds) or fails, the game keeps our lines and waits 30 seconds before trying again.
5. **No key = no internet call at all.** The label under the Oracle says `Oracle (offline)`. With AI working, it says `Oracle (AI)`.

The live link above has no key, so it always runs in offline mode. This is safe on purpose: a key put in a website can be read by anyone.

**How to check it yourself** (press `U` on Level Select, open 2-1, walk to the Oracle):

| Test | How | What you should see |
| :--- | :--- | :--- |
| No key | Open the live link, or run locally with no `.env.local` | `Oracle (offline)`, our lines, no AI call in the Network tab |
| AI forced off | Add `?ai=off` to the address, e.g. `http://localhost:5173/?ai=off` | `Oracle (offline)`, no AI call |
| AI on | Run locally with a key in `.env.local` (see [docs/AI.md](docs/AI.md)) | `Oracle (AI)`, one `/llm/v1/chat/completions` call |
| AI broken | Key set, then turn the network off (DevTools, Offline) | `Oracle (offline)` within 10 s, the game keeps running |

There are also automatic tests for this in `tests/unit/oracle.test.ts`.

## 6. Other things we added

- **Settings** (saved in your browser):
  - Difficulty: Easy (5 hearts, slower enemies), Normal (3 hearts), Hard (2 hearts, faster enemies).
  - Game speed: 0.75x, 1x or 1.25x. (Best times are only saved at 1x.)
  - Control sensitivity: how fast the hero speeds up.
  - Graphics: Low, Medium or High. Use Low on a slow phone or laptop.
  - Sound, FPS box, and touch controls (Auto / On / Off).
- **Tutorial button** on the Title screen.
- **Accounts and leaderboard** (Firebase):
  - Sign up with email and password, or with Google. Your progress (unlocked levels, best scores and times) is saved to your account, so you can keep playing on another device.
  - The leaderboard ranks players by their **best score in one run** (score carries over when you clear levels in a row, up to 2900).
  - It shows the top 50 in a list you can scroll (arrow keys, mouse wheel or drag), opens with **your own row** in view, and tells you your rank, for example "You are #12 of 57 players".
  - You never need an account to play. Firebase is only downloaded when you open the leaderboard, so the game still starts fast and works offline.
  - Scores are checked by Firestore security rules (`firestore.rules`): you can only change your own entry, the score must be between 0 and 2900, and it can never go down.
- **"How to play" box:** shows all controls for 5 seconds when a level starts.
- **FPS box (`F3`):** a small box at the top left that shows how smoothly the game runs. Click "more" for details. If the game runs slowly, it suggests Graphics: Low.
- **Sounds** for jump, coin, enemy stomp, hurt, colour switch, checkpoint and win.
- **Top bar:** current colour, timer, death count and hearts.
- **Results:** your time and deaths after each level. Your best time is saved.
- **Fits every screen:** no black bars on wide screens or phones, and text stays sharp.
- **Auto-pause** when you switch tabs, get a phone call, or turn the phone upright.
- **Gentle mode:** if your computer is set to "reduce motion", the screen does not shake or flash.

## 7. Run it on your computer

You need **Node.js 22.12 or newer**. Check with `node -v`.

```bash
npm install
npm run dev
```

Then open the link it shows (usually `http://localhost:5173`).

On Windows PowerShell, if `npm` gives a "script execution" error, type `npm.cmd` instead of `npm`.

**Useful commands:**

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Start the game locally |
| `npm run check` | Run every check: name, secret scan, levels, types, tests and build |
| `npm test` | Run the 61 automatic tests |
| `npm run build` | Make the files for a website, in `dist/` |
| `npm run validate` | Check that all level files are correct |

**Where things are:**

```text
src/
  levels/     level files (tutorial, world1, world2)
  scenes/     screens: Title, Level Select, Game, HUD, Pause, Settings, Results, Leaderboard, FPS box
  entities/   player, enemies (Walker, Wisp), coins, checkpoints, characters
  ai/         Oracle and the optional AI client
  online/     accounts, cloud save and leaderboard (Firebase, loaded only when needed)
  core/       drawing, sounds, screen fitting
  systems/    input, saving, settings, level loading
  ui/         buttons, "How to play" box, touch buttons, sign-in form
  utils/      colour-switch rules and other small helpers
tests/        automatic tests
firestore.rules   security rules for the leaderboard
```

**Turn on accounts and the leaderboard (optional):**

Without these steps the game works fully. The Leaderboard screen just says online accounts are not set up.

1. Create a Firebase project and add a **Web app**. Copy its config.
2. In **Authentication**, turn on **Email/Password** and **Google**.
3. Create a **Firestore database** (we use the `asia-southeast1` region), open its **Rules** tab, paste [firestore.rules](firestore.rules) and press **Publish**.
4. Put the config in `.env.local` (see [.env.example](.env.example)):

   ```bash
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_APP_ID=...
   ```

5. For a website, add the same 4 variables in your host's settings (on Vercel: Settings, Environment Variables), and add the website's address under Authentication, Settings, **Authorized domains**.

The Firebase web config is meant to be public. Your data is protected by the Firestore rules, not by hiding the config. (This is different from an AI key, which must never go into a website.)

## 8. For judges

- **Live game:** https://decodify-starter-team-skippers.vercel.app/
- Press **`U`** on Level Select to unlock everything and go straight to **2-1** and **2-2**.
- The game is fully playable with no AI and no internet calls.
- **Leaderboard:** press **`L`** on the Title screen. The top entries named `Demo ...` are demo players we added so the board is not empty. Create an account to see your own rank. Firebase is only contacted when you open the leaderboard or are signed in.
- If the link does not open on your network, try mobile data, or run it locally (section 7).
- The hackathon rules are in [docs/Decodify_Problem_Statement.pdf](docs/Decodify_Problem_Statement.pdf) and [docs/CHALLENGES.md](docs/CHALLENGES.md).
