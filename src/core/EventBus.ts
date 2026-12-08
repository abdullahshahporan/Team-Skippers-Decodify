import type { GameEvents } from '@/types';

type Handler<T> = (payload: T) => void;

/**
 * A tiny typed pub/sub bus shared by every scene.
 *
 * Why not Phaser's event emitter? Because scenes only see their *own* events.
 * The HUD needs to hear from the game scene, so we keep one global bus instead.
 *
 * Always remove your handlers when a scene shuts down:
 *
 *   const off = bus.on('coins:changed', ...);
 *   this.events.once('shutdown', off);
 */
export class EventBus<Events extends object> {
  private handlers = new Map<keyof Events, Set<Handler<never>>>();
  private taps = new Set<(event: keyof Events, payload: unknown) => void>();

  /** Hear every event (used by the stats overlay log). Returns an unsubscribe function. */
  onAny(handler: (event: keyof Events, payload: unknown) => void): () => void {
    this.taps.add(handler);
    return () => this.taps.delete(handler);
  }

  /** Subscribe. Returns an unsubscribe function. */
  on<K extends keyof Events>(event: K, handler: Handler<Events[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler as Handler<never>);
    return () => this.off(event, handler);
  }

  /** Subscribe for a single emission. */
  once<K extends keyof Events>(event: K, handler: Handler<Events[K]>): () => void {
    const off = this.on(event, (payload) => {
      off();
      handler(payload);
    });
    return off;
  }

  off<K extends keyof Events>(event: K, handler: Handler<Events[K]>): void {
    this.handlers.get(event)?.delete(handler as Handler<never>);
  }

  emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    for (const tap of this.taps) tap(event, payload);
    const set = this.handlers.get(event);
    if (!set) return;
    // Copy so handlers can unsubscribe during dispatch.
    for (const handler of [...set]) {
      (handler as Handler<Events[K]>)(payload);
    }
  }

  /** Drop every handler. Mainly useful in tests. */
  clear(): void {
    this.handlers.clear();
    this.taps.clear();
  }
}

export const bus = new EventBus<GameEvents>();
