import { MUTE_KEY } from '@/config/game';
import type { Phase } from '@/types';

/**
 * Tiny WebAudio synth. Every sound is generated, so there are no audio files
 * to load or license, and a missing/blocked AudioContext just means silence.
 *
 * One shared context; each sound is a short oscillator + gain envelope that
 * stops itself, so nothing accumulates between plays.
 */

let ctx: AudioContext | null = null;
let muted = readMuted();

function readMuted(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function audio(): AudioContext | null {
  if (muted || typeof window === 'undefined' || typeof AudioContext === 'undefined') return null;
  try {
    ctx ??= new AudioContext();
    // Browsers start the context suspended until a user gesture has happened.
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(
  from: number,
  to: number,
  ms: number,
  wave: OscillatorType = 'square',
  volume = 0.1,
  delayMs = 0,
): void {
  const ac = audio();
  if (!ac) return;
  const start = ac.currentTime + delayMs / 1000;
  const end = start + ms / 1000;

  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(to, end);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(gain).connect(ac.destination);
  osc.start(start);
  osc.stop(end + 0.02);
}

function arpeggio(notes: number[], stepMs: number, noteMs: number, volume: number): void {
  notes.forEach((freq, i) => tone(freq, freq, noteMs, 'triangle', volume, i * stepMs));
}

export const sfx = {
  jump: () => tone(330, 620, 110, 'square', 0.05),
  coin: () => {
    tone(988, 988, 55, 'square', 0.05);
    tone(1319, 1319, 120, 'square', 0.05, 55);
  },
  stomp: () => tone(260, 55, 150, 'triangle', 0.22),
  spring: () => tone(180, 880, 220, 'triangle', 0.14),
  hurt: () => tone(420, 90, 260, 'sawtooth', 0.08),
  die: () => tone(520, 50, 520, 'sawtooth', 0.09),
  phase: (phase: Phase) =>
    phase === 'A' ? tone(520, 1040, 120, 'sine', 0.16) : tone(1040, 520, 120, 'sine', 0.16),
  denied: () => {
    tone(150, 130, 80, 'square', 0.07);
    tone(150, 130, 80, 'square', 0.07, 110);
  },
  checkpoint: () => arpeggio([523, 659, 784], 80, 120, 0.1),
  win: () => arpeggio([523, 659, 784, 1047], 100, 200, 0.11),
};

export function isMuted(): boolean {
  return muted;
}

/** Flip mute, persist it, and return the new state. */
export function toggleMute(): boolean {
  muted = !muted;
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // Private mode: the setting just will not persist.
  }
  if (ctx) void (muted ? ctx.suspend() : ctx.resume());
  return muted;
}
