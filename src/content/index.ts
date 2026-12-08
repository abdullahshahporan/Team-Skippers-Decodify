import { consultOracle, fallbackLines, oracleEnabled, type OracleScript } from '@/ai/oracle';
import { registerEntity } from '@/core/Registry';
import { levelUsesPhase } from '@/data/legend';
import { Checkpoint } from '@/entities/Checkpoint';
import { Coin } from '@/entities/Coin';
import { Goal } from '@/entities/Goal';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { Walker } from '@/entities/enemies/Walker';
import { Wisp } from '@/entities/enemies/Wisp';
import { gameState } from '@/systems/GameState';
import { touchControlsWanted } from '@/systems/Settings';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  YOUR GAME LIVES HERE                                            │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * Every object in a level JSON is created by a factory registered below.
 * `"type": "coin"` in JSON -> the coin factory -> `new Coin(...)`.
 *
 * The built-ins are registered first. Add your own in the PARTICIPANT ZONE.
 *
 * The factory receives pixel coordinates (the level loader has already
 * converted the tile position for you).
 */

/* ------------------------------------------------------------ built-ins */

registerEntity('coin', (scene, spec) => new Coin(scene, spec.x, spec.y));

registerEntity('enemy.walker', (scene, spec) => new Walker(scene, spec.x, spec.y));

registerEntity('goal', (scene, spec) => new Goal(scene, spec.x, spec.y));

registerEntity('platform.moving', (scene, spec) => {
  return new MovingPlatform(scene, spec.x, spec.y, {
    dx: Number(spec.dx ?? 0),
    dy: Number(spec.dy ?? 0),
    speed: Number(spec.speed ?? 80),
  });
});

registerEntity('npc.keeper', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Keeper'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    // Optional: `"texture": "npc-smith"` in level JSON after preloading
    // `assets/npc-smith.png`. See docs/CHARACTERS.md.
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

/* ------------------------------------------------- PARTICIPANT ZONE ___ */

/* Team Skippers: the Phase Shift cast. */

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(String).filter((line) => line.trim() !== '') : [];

// Tutorial prompt: shown once the player walks past its x. Invisible.
registerEntity('tip', (scene, spec) => {
  const text = touchControlsWanted() && spec.touch ? spec.touch : spec.text;
  scene.addTip(spec.x, String(text ?? ''));
  return scene.add.zone(spec.x, spec.y, 1, 1);
});

registerEntity('checkpoint', (scene, spec) => new Checkpoint(scene, spec.x, spec.y));

registerEntity('enemy.wisp', (scene, spec) => {
  return new Wisp(scene, spec.x, spec.y, {
    phase: spec.phase === 'B' ? 'B' : 'A',
    range: Number(spec.range ?? 2),
    amp: Number(spec.amp ?? 0.5),
    speed: Number(spec.speed ?? 70),
  });
});

/**
 * The Oracle: authored lines load instantly; if an AI gateway is configured,
 * context-aware lines replace them when (and if) they arrive. The label shows
 * which one you are reading.
 */
registerEntity('npc.oracle', (scene, spec) => {
  const script: OracleScript = { greet: strings(spec.lines), hints: strings(spec.hints) };
  const context = {
    levelId: scene.levelDef.id,
    levelName: scene.levelDef.name,
    deaths: gameState.deaths,
    coins: gameState.levelCoins,
    usesPhase: levelUsesPhase(scene.levelDef),
  };
  const npc = new Npc(scene, spec.x, spec.y, {
    name: 'Oracle',
    lines: fallbackLines(context, script),
  });
  npc.setTint(0xc7b8ff);

  if (!oracleEnabled()) {
    npc.setTag('Oracle (offline)');
    return npc;
  }
  npc.setTag('Oracle (listening...)');
  void consultOracle(context, script).then((lines) => {
    if (!npc.active) return; // the level restarted while we waited
    if (lines) {
      npc.setLines(lines);
      npc.setTag('Oracle (AI)');
    } else {
      npc.setTag('Oracle (offline)');
    }
  });
  return npc;
});

// TODO(workshop): register your NPC here (challenge 1).
// TODO(workshop): register your enemy here (challenge 2).
// TODO(workshop): register your collectible here (challenge 6).
//
// One line each. The walkthroughs are in docs/CHALLENGES.md.
//
// Pattern:
//   import { MyThing } from '@/entities/MyThing';
//   registerEntity('my.thing', (scene, spec) => new MyThing(scene, spec.x, spec.y));

/**
 * A second NPC type. Copy this pattern for your own characters.
 *
 *   import { Npc } from '@/entities/Npc';
 *
 *   registerEntity('npc.smith', (scene, spec) =>
 *     new Npc(scene, spec.x, spec.y, {
 *       name: 'Smith',
 *       lines: ['I fix things.', 'Mostly things I broke.'],
 *     }),
 *   );
 *
 * Then in any level JSON:
 *
 *   { "type": "npc.smith", "x": 12, "y": 13 }
 */

/**
 * Your first enemy. Copy `Walker` (src/entities/enemies/Walker.ts) to a new
 * file, change how it moves, then register it here.
 *
 *   import { MySlime } from '@/entities/enemies/MySlime';
 *   registerEntity('enemy.slime', (scene, spec) => new MySlime(scene, spec.x, spec.y));
 */

// Nothing else needed: importing this file runs the registrations.
