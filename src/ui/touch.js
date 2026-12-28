// Controls for phones and tablets: a stick that appears under the left thumb, a camera you drag with the right, and buttons
// that change when you get into a car. Every finger is followed on its own, so you can steer and accelerate, or walk, look
// round and jump, at the same time. It feeds the same `held`, `stick`, `yaw` and `pitch` the keyboard and gamepad use.
import { $, h } from './dom.js';

/** Whether to show the touch controls: a touch screen without a mouse, or ?touch in the address for testing. */
export const touchy = () =>
  new URLSearchParams(location.search).has('touch') ||
  (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches);

const FOOT = [
  ['run', 'Sprint', 'hold'],
  ['brake', 'Jump', 'tap'],
  ['act', 'Use', 'hold'],
];
const CAR = [
  ['up', 'Gas', 'hold'],
  ['down', 'Brake', 'hold'],
  ['brake', 'Hand-brake', 'hold'],
  ['act', 'Get out', 'exit'],
  ['horn', 'Horn', 'hold'],
];
const TOP = [
  ['book', 'Notebook'],
  ['map', 'Map'],
  ['back', 'Pause'],
];
const RADIUS = 56; // how far the stick moves from where the thumb landed, in CSS pixels

export class Touch {
  constructor(app, input) {
    this.app = app;
    this.input = input;
    this.fingers = new Map();
    this.on = true;
    input.touch = this;
    document.documentElement.classList.add('touch');
    const button = ([name, label, how], mode) =>
      h(
        'button',
        { class: `tb ${name}`, 'data-name': name, 'data-how': how ?? 'tap', 'data-mode': mode, 'aria-label': label },
        h('span', {}, label),
      );
    this.el = h(
      'div',
      { id: 'touch', hidden: true },
      h('div', { class: 'zone move', 'data-zone': 'move' }),
      h('div', { class: 'zone look', 'data-zone': 'look' }),
      h('div', { class: 'stick', hidden: true }, h('i')),
      h(
        'div',
        { class: 'top' },
        TOP.map((b) => button(b, 'any')),
      ),
      h(
        'div',
        { class: 'pads foot' },
        FOOT.map((b) => button(b, 'foot')),
      ),
      h(
        'div',
        { class: 'pads car' },
        CAR.map((b) => button(b, 'car')),
      ),
      h('div', { class: 'hold-ring', hidden: true }),
    );
    this.rotate = h(
      'div',
      { id: 'rotate', hidden: true },
      h('div', {}, h('b', {}, 'Turn your phone sideways'), h('p', {}, 'Hearsay is played in landscape.')),
    );
    document.body.append(this.el, this.rotate);
    this.stick = this.el.querySelector('.stick');
    this.knob = this.stick.querySelector('i');
    this.ring = this.el.querySelector('.hold-ring');
    const down = (e) => this.down(e),
      move = (e) => this.move(e),
      up = (e) => this.up(e);
    this.el.addEventListener('pointerdown', down);
    this.el.addEventListener('pointermove', move);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) this.el.addEventListener(t, up);
    for (const t of ['touchstart', 'touchmove']) this.el.addEventListener(t, (e) => e.preventDefault(), { passive: false }); // no scrolling, zooming or pull-to-refresh while you play
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('resize', () => this.layout());
    this.layout();
    const row = (e) => {
        const li = e.target.closest('li');
        return li && this.app.now === 'play' ? [...li.parentNode.children].indexOf(li) : -1;
      },
      long = (n) => this.app.hud.list?.[n]?.hold && !this.app.options.tap;
    $('#prompts')?.addEventListener('click', (e) => {
      const n = row(e);
      if (n < 0 || long(n)) return;
      this.wide();
      this.app.hud.use(n);
    }); // tap a prompt to do it
    $('#prompts')?.addEventListener('pointerdown', (e) => {
      const n = row(e);
      if (n < 0 || !long(n)) return;
      e.preventDefault();
      this.wide();
      this.input.held.act = true;
      this.app.hud.use(n);
      const end = () => {
        this.input.held.act = false;
        for (const k of ['pointerup', 'pointercancel']) removeEventListener(k, end);
      };
      for (const k of ['pointerup', 'pointercancel']) addEventListener(k, end);
    }); // and one that takes a while: keep your thumb on it
  }
  /** Full screen and sideways, where the browser lets a page ask; it may refuse, and then the rotate sign does the asking. */
  async wide() {
    if (this.asked) return;
    this.asked = true;
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    } catch {
      /* not allowed here */
    }
    try {
      await screen.orientation?.lock?.('landscape');
    } catch {
      /* most phones only allow this in full screen, some never */
    }
  }
  layout() {
    const tall = innerHeight > innerWidth;
    this.rotate.hidden = !(tall && this.showing);
  }

  down(e) {
    const b = e.target.closest('.tb'),
      zone = e.target.closest('.zone');
    if (!b && !zone) return;
    e.preventDefault();
    this.el.setPointerCapture?.(e.pointerId);
    this.wide();
    if (b) {
      const name = b.dataset.name,
        how = b.dataset.how;
      b.classList.add('held');
      this.fingers.set(e.pointerId, { kind: 'button', name, how, el: b, t: performance.now() });
      if (how === 'exit') {
        if (this.speed() < 4) this.press('act');
        else this.ring.hidden = false;
        return;
      } // at speed, getting out takes a held press, so a brushed thumb cannot throw you out
      if (how === 'hold') this.input.held[name] = true;
      this.press(name);
      return;
    }
    const f = { kind: zone.dataset.zone, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
    this.fingers.set(e.pointerId, f);
    if (f.kind === 'move') {
      this.stick.hidden = false;
      this.stick.style.left = `${e.clientX}px`;
      this.stick.style.top = `${e.clientY}px`;
      this.knob.style.transform = '';
      this.input.thumb = { x: 0, z: 0 };
    }
  }
  move(e) {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    e.preventDefault();
    if (f.kind === 'look') {
      const o = this.app.options;
      this.input.yaw -= (e.clientX - f.x) * .0062 * o.look * this.input.fine;
      this.input.pitch += (e.clientY - f.y) * .0045 * o.look * (o.invert ? -1 : 1);
      f.x = e.clientX;
      f.y = e.clientY;
    } else if (f.kind === 'move') {
      let dx = e.clientX - f.x0,
        dy = e.clientY - f.y0;
      const d = Math.hypot(dx, dy);
      if (d > RADIUS) {
        dx *= RADIUS / d;
        dy *= RADIUS / d;
      }
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const k = Math.min(1, d / RADIUS),
        dead = k < .12 ? 0 : (k - .12) / .88,
        a = Math.atan2(dy, dx);
      this.input.thumb = { x: Math.cos(a) * dead, z: Math.sin(a) * dead };
    }
  }
  up(e) {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    this.fingers.delete(e.pointerId);
    if (f.kind === 'move') {
      this.stick.hidden = true;
      this.input.thumb = null;
    }
    if (f.kind === 'button') {
      f.el.classList.remove('held');
      if (f.how === 'hold') this.input.held[f.name] = false;
      if (f.how === 'exit') {
        this.ring.hidden = true;
        if (this.speed() >= 4 && performance.now() - f.t > 450) this.press('act');
      }
    }
  }
  press(name) {
    this.input.held[name] ??= false;
    this.input.tapped[name] = true;
    this.input.onPress(name);
    if (this.input.held[name] === false && name !== 'brake') delete this.input.held[name];
  }
  car() {
    return !!this.app.game?.state.player.car;
  }
  speed() {
    const p = this.app.game?.state.player,
      c = p?.car && this.app.game.car(p.car);
    return c ? Math.abs(c.v) : 0;
  }
  /** Each frame: show the controls while playing, the car's set in a car, and fire a held "get out" once it has been held. */
  update() {
    const playing = this.app.now === 'play',
      car = this.car();
    this.showing = true;
    this.el.hidden = !playing;
    this.el.classList.toggle('driving', car);
    this.layout();
    if (!playing && this.fingers.size) {
      for (const f of this.fingers.values()) {
        f.el?.classList.remove('held');
        if (f.how === 'hold') this.input.held[f.name] = false;
      }
      this.fingers.clear();
      this.stick.hidden = true;
      this.input.thumb = null;
      this.ring.hidden = true;
    }
    for (const f of this.fingers.values())
      if (f.how === 'exit' && !this.ring.hidden && performance.now() - f.t > 450) {
        this.ring.hidden = true;
        f.how = 'done';
        this.press('act');
      }
    $('#view')?.classList.toggle('touching', playing);
  }
}
