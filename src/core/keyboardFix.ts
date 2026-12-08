import Phaser from 'phaser';

/**
 * Phaser 3.90 quirk: every key event re-runs each scene's keyboard plugin over
 * the whole frame's event queue, so a key pressed and released inside one
 * frame fires its `keydown-*` handlers twice (one tap of Esc paused twice, one
 * tap of an arrow in Settings moved two steps). Here each plugin only sees the
 * events it has not handled yet.
 */
type PluginInternals = { manager: { queue: KeyboardEvent[] }; __seen?: WeakSet<KeyboardEvent> };

const proto = Phaser.Input.Keyboard.KeyboardPlugin.prototype as unknown as PluginInternals & {
  update: () => void;
};
const original = proto.update;

proto.update = function (this: PluginInternals) {
  const manager = this.manager;
  const all = manager.queue;
  const seen = (this.__seen ??= new WeakSet());
  const fresh = all.filter((event) => !seen.has(event));
  fresh.forEach((event) => seen.add(event));
  manager.queue = fresh;
  try {
    original.call(this);
  } finally {
    manager.queue = all;
  }
};
