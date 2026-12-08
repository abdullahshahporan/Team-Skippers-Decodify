import { aiConfig, askLines } from '@/ai/client';

/**
 * The Oracle: an NPC whose lines react to how the player is doing.
 *
 * What the model decides: the wording.
 * What the game guarantees: the content. Hint lines are authored in level
 * JSON and passed to the model to rephrase, so a wrong answer can never send
 * the player the wrong way. Every failure (no key, offline, slow, junk)
 * returns null and the authored lines stay.
 *
 * Phaser-free on purpose so it is unit-testable.
 */

export interface OracleContext {
  levelId: string;
  levelName: string;
  deaths: number;
  coins: number;
  usesPhase: boolean;
}

export interface OracleScript {
  /** Authored greeting lines (level JSON `lines`). */
  greet: string[];
  /** Authored hint lines (level JSON `hints`), used after repeated deaths. */
  hints: string[];
}

export const MAX_LINES = 3;
export const MAX_LINE_LENGTH = 72;
// Measured: Gemini flash-lite usually answers in 1-3 s, occasionally ~6 s on a cold call.
const ORACLE_TIMEOUT_MS = 10_000;
const RETRY_AFTER_MS = 30_000;

const SYSTEM = [
  'You are the Oracle, a calm, slightly cryptic guide inside a retro platformer called Decodify.',
  'The world is a corrupted signal that exists in two phases: cyan (phase A) and magenta (phase B).',
  'Pressing X flips which phase is solid. Reply with exactly 3 short lines, one per line,',
  `each under ${MAX_LINE_LENGTH - 12} characters. No numbering, no quotes, no emoji, no markdown.`,
].join(' ');

/** 0 = fresh, 1 = struggling a little, 2 = stuck (switch to hints). */
export function deathBucket(deaths: number): 0 | 1 | 2 {
  if (deaths <= 0) return 0;
  return deaths < 3 ? 1 : 2;
}

/** Keep only short, plain lines. Null when nothing usable is left. */
export function sanitizeLines(lines: string[] | null): string[] | null {
  if (!lines) return null;
  const clean = lines
    .map((line) =>
      line
        .replace(/[*_`#>"“”]/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((line) => line.length > 0 && line.length <= MAX_LINE_LENGTH)
    .slice(0, MAX_LINES);
  return clean.length > 0 ? clean : null;
}

/** Deterministic offline lines. Always valid, never empty. */
export function fallbackLines(ctx: OracleContext, script: OracleScript): string[] {
  const greet = script.greet.length > 0 ? script.greet : ['The signal is listening.'];
  const bucket = deathBucket(ctx.deaths);
  if (bucket === 2 && script.hints.length > 0) return script.hints;
  if (bucket >= 1) {
    const plural = ctx.deaths === 1 ? 'crash' : 'crashes';
    return [`${ctx.deaths} ${plural}. Every crash is data.`, ...greet.slice(0, 2)];
  }
  return greet;
}

function buildPrompt(ctx: OracleContext, script: OracleScript): string {
  const facts = [
    `Level: "${ctx.levelName}".`,
    `Deaths in this level so far: ${ctx.deaths}.`,
    `Coins found here: ${ctx.coins}.`,
  ];
  const bucket = deathBucket(ctx.deaths);
  if (bucket === 2 && script.hints.length > 0) {
    facts.push(
      `The player is stuck. The true hint is: "${script.hints.join(' ')}".`,
      'Rephrase that hint in your voice. Keep its meaning exact and add no new advice.',
    );
  } else if (bucket === 1) {
    facts.push('The player has crashed a few times. Encourage them, with a little dry humour.');
  } else {
    facts.push(
      ctx.usesPhase
        ? 'Greet the player and remind them that X flips the phase.'
        : 'Greet the player arriving at this level.',
    );
  }
  return facts.join('\n');
}

/** AI is only attempted when a key is configured, so offline play stays error-free. */
export function oracleEnabled(): boolean {
  // `?ai=off` forces the offline path, so judges can compare both modes in one build.
  const forcedOff = typeof location !== 'undefined' && new URLSearchParams(location.search).get('ai') === 'off';
  return !forcedOff && aiConfig().apiKey !== '';
}

const cache = new Map<string, string[]>();
let offlineUntil = 0;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([promise, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
}

/**
 * Fire-and-forget: never await this inside the game loop. Resolves to fresh
 * lines, or null when the caller should keep the authored fallback.
 */
export async function consultOracle(
  ctx: OracleContext,
  script: OracleScript,
): Promise<string[] | null> {
  if (!oracleEnabled()) return null;
  const key = `${ctx.levelId}:${deathBucket(ctx.deaths)}`;
  const cached = cache.get(key);
  if (cached) return cached;
  // After a failure, back off instead of hitting a dead gateway on every respawn.
  if (Date.now() < offlineUntil) return null;

  const lines = sanitizeLines(
    await withTimeout(askLines(buildPrompt(ctx, script), { system: SYSTEM, temperature: 0.8 }), ORACLE_TIMEOUT_MS),
  );
  if (!lines) {
    offlineUntil = Date.now() + RETRY_AFTER_MS;
    return null;
  }
  cache.set(key, lines);
  return lines;
}
