// Keyboard, mouse and gamepad, turned into one small set of intentions.
const KEY = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  ShiftLeft: 'run',
  ShiftRight: 'run',
  Space: 'brake',
  KeyE: 'act',
  Enter: 'act',
  Tab: 'book',
  KeyN: 'book',
  KeyM: 'map',
  Escape: 'back',
  KeyP: 'back',
  KeyQ: 'lookl',
  KeyR: 'lookr',
  KeyT: 'auto',
  KeyV: 'view',
  KeyH: 'horn',
  KeyZ: 'sigl',
  KeyC: 'sigr',
  KeyX: 'hazard',
  KeyF: 'bag',
  KeyL: 'torch',
  KeyU: 'brolly',
};
/** What a player may move to another key, with the key it has at the start. Arrows, Enter and Esc always work. */
export const BIND = {
  up: 'KeyW',
  down: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  run: 'ShiftLeft',
  act: 'KeyE',
  brake: 'Space',
  book: 'Tab',
  map: 'KeyM',
  auto: 'KeyT',
  view: 'KeyV',
  lookl: 'KeyQ',
  lookr: 'KeyR',
  horn: 'KeyH',
  sigl: 'KeyZ',
  sigr: 'KeyC',
  hazard: 'KeyX',
  bag: 'KeyF',
  torch: 'KeyL',
  brolly: 'KeyU',
};
const SPARE = { run: 'ShiftRight' },
  FIXED = new Set(['Escape', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
export const codeOf = (options, name) => options.keys?.[name] ?? BIND[name];
export const keyName = (code) =>
  code
    .replace(/^(Key|Digit)/, '')
    .replace(/^(Shift|Control|Alt|Meta)(Left|Right)$/, (_, k, side) => (side === 'Left' ? k : `Right ${k}`))
    .replace(/([a-z])([A-Z0-9])/g, '$1 $2');
/** Gives an action a new key. Whoever had that key gets the old one in exchange. Returns false for keys that cannot be used. */
export function rebind(options, name, code) {
  if (FIXED.has(code) || /^(Digit|Numpad|F)\d/.test(code)) return false;
  const keys = { ...options.keys },
    old = codeOf(options, name),
    other = Object.keys(BIND).find((n) => n !== name && codeOf(options, n) === code);
  keys[name] = code;
  if (other) keys[other] = old;
  options.keys = keys;
  return true;
}
/** Keys the player moved before there were as many actions: an action added since, whose key they had already given to another,
 *  goes to a free one instead of taking it. */
export function settle(options) {
  const own = options.keys ?? {},
    used = new Set([...Object.values(own), ...Object.keys(KEY)]);
  for (const [name, code] of Object.entries(BIND))
    if (!own[name] && Object.entries(own).some(([n, c]) => n !== name && c === code)) {
      const free = ['KeyG', 'KeyB', 'KeyJ', 'KeyK', 'KeyU', 'KeyI', 'KeyO', 'KeyY'].find((c) => !used.has(c));
      if (free) {
        options.keys = { ...options.keys, [name]: free };
        used.add(free);
      }
    }
  return options;
}
export function keymap(options) {
  settle(options);
  const map = { ...KEY };
  for (const [name, code] of Object.entries(BIND))
    if (codeOf(options, name) !== code) {
      delete map[code];
      if (SPARE[name]) delete map[SPARE[name]];
    }
  for (const name of Object.keys(BIND)) map[codeOf(options, name)] = name;
  return map;
}
const PAD = { 0: 'act', 1: 'back', 2: 'alt', 3: 'book', 5: 'run', 7: 'run', 8: 'map', 9: 'back', 11: 'view' };

export class Input {
  /** onPress(name, index) fires once per press; `held` says what is down now. */
  constructor(canvas, options, onPress) {
    Object.assign(this, {
      canvas,
      options,
      onPress,
      held: {},
      tapped: {},
      yaw: 0,
      pitch: 0,
      fine: 1,
      pad: {},
      stick: null,
      playing: false,
      keys: keymap(options),
    });
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement && e.code !== 'Escape') return;
      const name = this.keys[e.code],
        digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      if (name === 'book' || name === 'map' || (this.playing && name)) e.preventDefault();
      if (e.repeat) return;
      if (digit) {
        this.held.digit = true;
        return this.onPress('digit', +digit[1]);
      }
      if (!name) return;
      this.held[name] = true;
      this.tapped[name] = true; // a quick tap may come and go between two frames
      this.onPress(name);
    });
    addEventListener('keyup', (e) => {
      const name = this.keys[e.code];
      if (name) this.held[name] = false;
      if (/^(?:Digit|Numpad)[1-9]$/.test(e.code)) this.held.digit = false;
    });
    addEventListener('blur', () => {
      this.held = {};
    });
    canvas.addEventListener('mousedown', () => {
      if (this.playing && !document.pointerLockElement && !this.touch) this.lock();
    });
    addEventListener('mousemove', (e) => {
      if (!this.playing || (document.pointerLockElement !== canvas && !(e.buttons & 1 && e.target === canvas))) return;
      this.yaw -= e.movementX * 0.0024 * options.look * this.fine;
      this.pitch += e.movementY * 0.0019 * options.look * this.fine * (options.invert ? -1 : 1);
    });
  }
  rebound() {
    this.keys = keymap(this.options);
    this.held = {};
  }
  lock() {
    if (this.touch) return;
    try {
      this.canvas.requestPointerLock?.()?.catch?.(() => {});
    } catch {
      /* not allowed here; dragging still works */
    }
  }
  release() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  poll(dt) {
    const g = navigator.getGamepads?.().find?.((p) => p?.connected);
    this.stick = null;
    if (g) {
      const dead = (v) => (Math.abs(v) < 0.16 ? 0 : v);
      this.stick = { x: dead(g.axes[0]), z: dead(g.axes[1]) };
      if (this.playing) {
        this.yaw -= dead(g.axes[2]) * dt * 2.6 * this.options.look * this.fine;
        this.pitch += dead(g.axes[3]) * dt * 1.6 * this.options.look * (this.options.invert ? -1 : 1);
      }
      for (const [i, name] of Object.entries(PAD)) {
        const down = !!g.buttons[i]?.pressed;
        if (down !== !!this.pad[i]) {
          this.pad[i] = down;
          this.held[name] = down;
          if (down) this.onPress(name);
        }
      }
      for (const [i, k] of [
        [12, -1],
        [13, 1],
      ]) {
        const down = !!g.buttons[i]?.pressed;
        if (down && !this.pad[i]) this.onPress('step', k);
        this.pad[i] = down;
      }
    }
    if (this.playing) this.yaw += ((this.held.lookl ? 1 : 0) - (this.held.lookr ? 1 : 0)) * dt * 2 * this.fine;
  }
  /** Raw stick: x right, z towards you. */
  move() {
    const h = this.held,
      x = (h.right ? 1 : 0) - (h.left ? 1 : 0),
      z = (h.down ? 1 : 0) - (h.up ? 1 : 0);
    const s = this.thumb ?? this.stick;
    if (!s) return { x, z };
    return { x: x || s.x, z: z || s.z }; // a key and the stick together: steer with one, drive with the other
  }
  /** At the pool table: you aim by looking, and by the walking keys or the stick for the last little; drawing the cue back is a button held. */
  forTable(dt, draw) {
    const { x } = this.move();
    if (x && !draw) this.yaw -= x * dt * (this.held.run ? .05 : .22);
    return { aim: this.yaw, draw };
  }
  /** What to hand the simulation: on foot the stick is relative to the camera, in a car it is raw. */
  forGame(driving) {
    const { x, z } = this.move(),
      run = this.options.alwaysRun ? !this.held.run : !!this.held.run;
    if (driving) return { x, z, brake: !!this.held.brake };
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw);
    const jump = !!(this.held.brake || this.tapped.brake);
    this.tapped.brake = false;
    return { x: -s * z - c * x, z: -c * z + s * x, run, jump };
  }
}
