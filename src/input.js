// Keyboard, mouse and gamepad, turned into one small set of intentions.
const KEY = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'run', ShiftRight: 'run', Space: 'brake', KeyE: 'act', Enter: 'act', Tab: 'book', KeyN: 'book', KeyM: 'map', Escape: 'back', KeyP: 'back', KeyQ: 'lookl', KeyR: 'lookr',
};
const PAD = { 0: 'act', 1: 'back', 2: 'alt', 3: 'book', 5: 'run', 7: 'run', 8: 'map', 9: 'back' };

export class Input {
  /** onPress(name, index) fires once per press; `held` says what is down now. */
  constructor(canvas, options, onPress) {
    Object.assign(this, { canvas, options, onPress, held: {}, yaw: 0, pitch: 0, pad: {}, stick: null, playing: false });
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement && e.code !== 'Escape') return;
      const name = KEY[e.code], digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      if (name === 'book' || name === 'map' || (this.playing && name)) e.preventDefault();
      if (e.repeat) return;
      if (digit) return this.onPress('digit', +digit[1]);
      if (!name) return;
      this.held[name] = true;
      this.onPress(name);
    });
    addEventListener('keyup', (e) => { const name = KEY[e.code]; if (name) this.held[name] = false; });
    addEventListener('blur', () => { this.held = {}; });
    canvas.addEventListener('mousedown', () => { if (this.playing && !document.pointerLockElement) this.lock(); });
    addEventListener('mousemove', (e) => {
      if (!this.playing || (document.pointerLockElement !== canvas && !(e.buttons & 1 && e.target === canvas))) return;
      this.yaw -= e.movementX * 0.0024 * options.look;
      this.pitch += e.movementY * 0.0019 * options.look * (options.invert ? -1 : 1);
    });
  }
  lock() { try { this.canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* not allowed here; dragging still works */ } }
  release() { if (document.pointerLockElement) document.exitPointerLock(); }

  poll(dt) {
    const g = navigator.getGamepads?.().find?.((p) => p?.connected); this.stick = null;
    if (g) {
      const dead = (v) => (Math.abs(v) < 0.16 ? 0 : v);
      this.stick = { x: dead(g.axes[0]), z: dead(g.axes[1]) };
      if (this.playing) { this.yaw -= dead(g.axes[2]) * dt * 2.6 * this.options.look; this.pitch += dead(g.axes[3]) * dt * 1.6 * this.options.look * (this.options.invert ? -1 : 1); }
      for (const [i, name] of Object.entries(PAD)) {
        const down = !!g.buttons[i]?.pressed;
        if (down !== !!this.pad[i]) { this.pad[i] = down; this.held[name] = down; if (down) this.onPress(name); }
      }
      for (const [i, k] of [[12, -1], [13, 1]]) { const down = !!g.buttons[i]?.pressed; if (down && !this.pad[i]) this.onPress('step', k); this.pad[i] = down; }
    }
    if (this.playing) this.yaw += ((this.held.lookl ? 1 : 0) - (this.held.lookr ? 1 : 0)) * dt * 2;
  }
  /** Raw stick: x right, z towards you. */
  move() {
    const h = this.held, x = (h.right ? 1 : 0) - (h.left ? 1 : 0), z = (h.down ? 1 : 0) - (h.up ? 1 : 0);
    return x || z || !this.stick ? { x, z } : this.stick;
  }
  /** What to hand the simulation: on foot the stick is relative to the camera, in a car it is raw. */
  forGame(driving) {
    const { x, z } = this.move(), run = this.options.alwaysRun ? !this.held.run : !!this.held.run;
    if (driving) return { x, z, brake: !!this.held.brake };
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    return { x: -s * z - c * x, z: -c * z + s * x, run };
  }
}
