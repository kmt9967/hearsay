// Joins the simulation to the screen: modes, the frame loop, saving and the first steps of a new game.
import { pocketed } from './core/shops.js';
import { Chatter } from './audio/chatter.js';
import { found } from './core/speech.js';
import { Sound } from './audio/audio.js';
import { BY_ID } from './core/cast.js';
import { DOORS, groundAt, route, straight } from './core/city.js';
import { SOLIDS, steer } from './core/solids.js';
import { around } from './core/crowd.js';
import { Game } from './core/game.js';
import { STEP_AT, lanternNight } from './core/night.js';
import { plan } from './core/people.js';
import { dist } from './core/rng.js';
import { Input, codeOf, keyName } from './input.js';
import { Touch, touchy } from './ui/touch.js';
import { QUALITY, suggest } from './render/assets.js';
import { View } from './render/view.js';
import { Gearbox } from './render/gearbox.js';
import { isTwo } from './core/ride.js';
import { $, first } from './ui/dom.js';
import { Hud } from './ui/hud.js';
import { Notebook } from './ui/notebook.js';
import { Shop } from './ui/shop.js';
import { ROOMS } from './core/rooms.js';
import { TRIALS, medalOf, trialTarget } from './core/outings.js';
import { inFrame, score } from './core/pool.js';
import { Screens } from './ui/screens.js';
import { Talk } from './ui/talk.js';

const SAVE = 'hearsay.save',
  OPT = 'hearsay.options';
const store = {
  get(k) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      /* private window: play on without saving */
    }
  },
};
const query = new URLSearchParams(location.search);

// The first few minutes teach by doing. Each step ends when the player has really done it.
const STEPS = [
  {
    title: 'Talk to Odile',
    text: 'She runs the café, and she is the one friend you have.',
    who: 'odile',
    done: (a) => a.game.talkingTo === 'odile' || a.game.state.flags.toldOdile,
  },
  {
    title: 'Earn some money',
    text: (a) => `Open your notebook with ${a.keyFor('book')} and take a job under Work.`,
    done: (a) => a.game.state.job || a.game.state.stats.jobs > 0,
  },
  { title: 'Finish the job', text: 'Follow the orange marker.', done: (a) => a.game.state.stats.jobs > 0 },
  {
    title: 'Watch it travel',
    text: 'Whoever saw that will pass it on. Open the Wire in your notebook.',
    done: (a) => a.game.state.flags.wire,
  },
  {
    title: 'Find proof',
    text: 'The Case page in your notebook lists four ways to learn who burned the ferry.',
    done: (a) => a.game.state.clues.length > 0,
  },
  { title: 'Turn the jury', text: 'Show your proof to jurors. Four of the seven must doubt it was you.', done: () => false },
];

class App {
  static options() {
    return {
      volume: 0.8,
      dialogue: 1,
      music: 0.45,
      effects: 0.8,
      ambience: 0.8,
      subtitles: true,
      myVoice: true,
      look: 1,
      text: 1,
      quality: '',
      frames: 'as many as it can',
      view: 'near',
      invert: false,
      alwaysRun: false,
      tap: false,
      stay: 1,
      speed: 1,
      colours: 'red and green',
      contrast: false,
      keys: {},
      calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
      ...JSON.parse(store.get(OPT) ?? '{}'),
    };
  }
  constructor(options, view) {
    this.options = options;
    this.sound = new Sound(this.options);
    this.chatter = new Chatter(this);
    this.gearbox = new Gearbox();
    this.signal = { car: null, side: 0, hazard: false, armed: false };
    this.view = view;
    this.input = new Input($('#view'), this.options, (name, n) => this.press(name, n));
    if (touchy()) this.touch = new Touch(this, this.input);
    this.wire = [];
    this.pinned = null;
    this.now = 'title';
    this.screens = new Screens(this);
    this.hud = new Hud(this);
    this.book = new Notebook(this);
    this.talk = new Talk(this);
    this.shop = new Shop(this);
    this.load(this.backdrop());
    this.applyOptions();
    addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.save();
        if (this.now === 'play') this.mode('pause');
      }
    });
    addEventListener('pagehide', () => this.save());
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && this.now === 'play' && this.locked) this.mode('pause');
      this.locked = !!document.pointerLockElement;
    });
    addEventListener('pointerdown', () => this.sound.start());
    addEventListener('keydown', (e) => {
      this.sound.start();
      if (e.code === 'F9' && this.view.debug) {
        e.preventDefault();
        this.hud.toast(this.view.debug.toggle() ? 'Collision outlines on (F9 to hide).' : 'Collision outlines off.');
      }
    });
  }
  /** The first picture, once everything it needs is on the graphics card. */
  async open(progress) {
    const t = performance.now() / 1000;
    this.view.orbit((this.opened = t));
    await this.view.warm(this.game, t, progress);
    this.opened = performance.now() / 1000;
    this.mode('title');
    this.last = performance.now();
    requestAnimationFrame((n) => this.frame(n));
  }
  backdrop() {
    const g = new Game(5);
    g.state.t = 19.2 * 20;
    g.state.player.hidden = true;
    return g;
  }
  load(game) {
    this.game = game;
    this.wire = [];
    this.auto = null;
    this.pinned = game.state.flags.pinned ?? null;
    this.view.start(game);
    this.view.people.voices = this.sound.voices;
    this.sound.voices.quiet();
    this.hud.bubbles.clear();
    this.hud.jury = this.hud.ids = this.hud.taskKey = null;
    this.input.yaw = game.state.player.a;
    this.input.pitch = 0.05;
  }
  applyOptions() {
    store.set(OPT, JSON.stringify(this.options));
    document.documentElement.style.setProperty('--text', this.options.text);
    Object.assign(document.body.dataset, {
      colours: this.options.colours.split(' ')[0],
      contrast: this.options.contrast ? 'high' : '',
    });
    this.input.rebound();
    this.hud.ids = null;
    this.sound.volume();
    this.view.resize();
  }

  saved() {
    const t = store.get(SAVE);
    if (!t) return null;
    try {
      const g = Game.load(t);
      return g.state.ended ? null : g;
    } catch {
      return null;
    }
  }
  save() {
    if (this.now !== 'title' && !this.game.state.ended) store.set(SAVE, this.game.save());
  }
  begin(seed = query.has('seed') ? +query.get('seed') : Math.floor(Math.random() * 1e9)) {
    this.load(new Game(seed));
    this.mode('play');
    this.save();
  }
  /** A new picture setting needs new textures and models: start again, and carry on where you were. */
  restart() {
    const going = this.now !== 'title';
    this.save();
    try {
      if (going) sessionStorage.setItem('hearsay.carryOn', '1');
    } catch {
      /* the title screen will do */
    }
    const u = new URL(location.href);
    u.searchParams.delete('quality');
    location.replace(u);
  }
  resume() {
    const g = this.saved();
    if (g) {
      this.load(g);
      this.mode('play');
    } else this.screens.show('title');
  }
  toTitle() {
    this.load(this.backdrop());
    this.mode('title');
  }

  /** One of title, play, talk, book, pause, end. The town only moves in play (and behind the title). */
  mode(to, arg) {
    const was = this.now;
    this.now = to;
    document.body.dataset.mode = to;
    this.input.playing = to === 'play';
    this.sound.hush(to !== 'play');
    if (was === 'talk' && to !== 'talk') this.talk.close();
    if (was === 'shop' && to !== 'shop') this.shop.close();
    if (was === 'book' && to !== 'book') {
      this.book.close();
      this.sound.play('close');
    }
    if (to === 'play') {
      this.screens.hide();
      document.activeElement?.blur();
      if (was !== 'play') this.input.lock();
    } else {
      this.locked = false;
      this.input.release();
      this.input.held = {};
    }
    if (to === 'talk') this.talk.open(arg);
    if (to === 'shop') this.shop.open(arg);
    if (to === 'book') {
      this.sound.play('open');
      this.book.open(arg);
    }
    if (to === 'title') {
      this.sound.voices.quiet();
      this.screens.show('title');
    }
    if (to === 'pause') this.screens.show('pause');
    if (to === 'end') {
      store.set(SAVE, null);
      this.screens.show('hearing');
      this.sound.play('bell');
    }
  }

  /** Indicators and hazards on the car you drive. Left is 1 (the car's left, as motors.js has it). A second press of the same side cancels it. */
  indicate(name) {
    const p = this.game.state.player,
      c = p.car && this.game.car(p.car),
      k = this.signal;
    if (!c || isTwo(c)) return;
    if (name === 'hazard') k.hazard = !k.hazard;
    else {
      const side = name === 'sigl' ? 1 : -1;
      k.side = k.side === side ? 0 : side;
      k.armed = false;
    }
    this.sound.play('click');
  }
  /** Each picture, for what the car shows and sounds like: the gearbox and revs, the indicators cancelling as the wheel comes back, the brake. */
  drive(dt) {
    const p = this.game.state.player,
      c = p.car && this.game.car(p.car),
      k = this.signal,
      cars = this.view.cars;
    if (!c || c.id !== k.car) Object.assign(k, { car: c?.id ?? null, side: 0, hazard: false, armed: false }); // a car you get out of keeps nothing on
    const { z } = this.input.move();
    this.gearbox.update(this.now === 'play' ? c : null, c ? -z : 0, dt);
    this.sound.gearbox = this.gearbox;
    if (c && k.side) {
      const turned = (c.steer ?? 0) * k.side;
      if (turned > .25) k.armed = true;
      else if (k.armed && turned < .06) {
        k.side = 0;
        k.armed = false;
      }
    } // the cam behind the wheel knocks it off as you straighten up
    if (cars) {
      cars.signal = c ? k : null;
      cars.brake = !!c && this.input.move().z > .3 && (c.v ?? 0) > .2;
      /* the foot brake; the handbrake lights nothing */ const on = cars.blinking;
      if (on !== this.blinked) {
        this.blinked = on;
        if (c && (k.side || k.hazard)) this.sound.play('tick', on ? 1 : 0);
      }
    }
  }

  /** Something out of your pockets: the best of what is there, or the one the notebook names. */
  pocket(k) {
    if (this.game.use(k)) return true;
    const p = this.game.state.player;
    if (!p.car && !p.snack)
      this.hud.toast(
        !pocketed(p)
          ? 'Your pockets are empty. The grocery, the chemist and the petrol station sell things you can carry.'
          : 'You do not need anything just now.',
      );
    this.sound.play('close');
    return false;
  }
  torch() {
    const p = this.game.state.player;
    if (!p.keeps?.torch) return this.hud.toast('You have no torch. Brightwave Electrical on the Avenue sells them.');
    p.light = !p.light;
    this.sound.play('tick', p.light ? 1 : 0);
  }

  brolly() {
    const p = this.game.state.player;
    if (!p.keeps?.umbrella) return this.hud.toast('You have no umbrella. Freshway Grocery has a stand of them by the door.');
    p.brolly = p.brolly === false;
    this.sound.play('tick', p.brolly ? 1 : 0);
    this.hud.toast(p.brolly ? 'Your umbrella opens by itself when it rains.' : 'You leave your umbrella closed.');
  }

  press(name, n) {
    const m = this.now;
    if (m === 'play') {
      if (name === 'sigl' || name === 'sigr' || name === 'hazard') this.indicate(name);
      else if (name === 'bag') this.pocket();
      else if (name === 'torch') this.torch();
      else if (name === 'brolly') this.brolly();
      else if (name === 'horn') {
        const c = this.game.state.player.car && this.game.car(this.game.state.player.car);
        if (c) {
          this.sound.town?.horn(c.x, c.z);
          this.game.emit?.('horn', { x: c.x, z: c.z });
        }
      } else if (name === 'view') {
        this.options.view = this.options.view === 'far' ? 'near' : 'far';
        this.applyOptions();
      } else if (name === 'act') this.hud.use();
      else if (name === 'digit') this.hud.use(n - 1);
      else if (name === 'step') {
        this.hud.sel = Math.max(0, this.hud.sel + n);
      } else if (name === 'book') this.mode('book');
      else if (name === 'map') this.mode('book', 'map');
      else if (name === 'auto') this.auto = this.auto ? null : {};
      else if (name === 'back') this.mode('pause');
    } else if (m === 'talk') {
      if (name === 'digit') this.talk.choose(n - 1);
      else if (name === 'up' || name === 'down') this.talk.step(name === 'up' ? -1 : 1);
      else if (name === 'step') this.talk.step(n);
      else if (name === 'back') this.mode('play');
      else if (name === 'act' && document.activeElement?.tagName !== 'BUTTON') this.talk.choose();
    } else if (m === 'shop') {
      if (name === 'back') this.shop.leave();
      else if (name === 'up' || name === 'down') this.shop.step(name === 'up' ? -1 : 1);
      else if (name === 'step') this.shop.step(n);
      else if (name === 'act' && document.activeElement?.tagName !== 'BUTTON') this.shop.step(1);
    } else if (m === 'book') {
      if (name === 'back' || name === 'book') this.mode('play');
      else if (name === 'left' || name === 'right') this.book.turn(name === 'left' ? -1 : 1);
      else if (name === 'step') $('#page').scrollBy(0, n * 120);
      else if (name === 'map') this.mode('play');
    } else if (name === 'back' && m === 'pause') this.mode('play');
    else if (name === 'step' || name === 'up' || name === 'down') {
      const all = [...$('#screen').querySelectorAll('button, input, select')],
        k = name === 'up' ? -1 : name === 'down' ? 1 : n;
      if (document.activeElement?.type !== 'range' && document.activeElement?.tagName !== 'SELECT')
        all[(all.indexOf(document.activeElement) + k + all.length) % all.length]?.focus();
    } else if (name === 'act' && this.input.held.act && this.input.pad[0]) document.activeElement?.click();
  }
  /** How to name a control in the hints: the key, or on a phone the button. */
  keyFor(name) {
    return this.touch
      ? ({ book: 'the Notebook button', map: 'the Map button', act: 'Use', run: 'Sprint', brake: 'Jump' }[name] ?? name)
      : keyName(codeOf(this.options, name));
  }
  act(id) {
    this.auto = null;
    this.game.act(id);
    this.events();
  }
  pin(id) {
    this.pinned = this.game.state.flags.pinned = id;
  }
  seenWire() {
    if (this.game.state.stats.jobs > 0) this.game.state.flags.wire = 1;
  }

  /** What to do next, for the panel on the left. */
  step() {
    const f = this.game.state.flags;
    f.step ??= 0;
    while (f.step < STEPS.length - 1 && STEPS[f.step].done(this)) f.step++;
    return STEPS[f.step];
  }
  whereIs(id) {
    const n = this.game.state.npcs[id];
    return n.inside ? DOORS[plan(id, this.game.hour(), this.game.day()).place] : n;
  }
  night() {
    return lanternNight(this.game.hour(), this.game.day()) && !this.game.state.night?.spoke;
  }
  goal() {
    if (inFrame(this.game.state, 'you')) return null;
    const gate = trialTarget(this.game.state);
    if (gate) return gate;
    const job = this.game.jobs.target();
    if (job) return job;
    if (this.pinned) return typeof this.pinned === 'object' ? this.pinned : (DOORS[this.pinned] ?? this.whereIs(this.pinned)); // a place, a person, or a spot you marked on the map
    if (this.night()) return STEP_AT;
    const s = this.step();
    return s.who ? this.whereIs(s.who) : null;
  }
  task() {
    const frame = score(this.game.state);
    if (frame) return frame;
    const j = this.game.state.job,
      run = this.game.state.trial;
    if (run) {
      const t = TRIALS.find((q) => q.id === run.id),
        m = medalOf(t, run.t);
      return {
        title: t.name,
        text: `Gate ${run.gate + 1} of ${t.gates.length}. ${m ? `${m[0].toUpperCase()}${m.slice(1)} until ${t[m]} s.` : 'No medal now, but finish it.'}`,
        left: Math.floor(run.t),
        up: true,
      };
    }
    if (j?.side)
      return {
        title: j.title,
        left: j.left === null ? null : Math.ceil(j.left),
        text:
          j.stage === 'pickup'
            ? j.kind === 'cab'
              ? 'Bring a car to the guest at the hotel door, and stop.'
              : 'Collect it at the marker.'
            : j.stops
              ? `${j.stops.length} ${j.stops.length === 1 ? 'kitchen' : 'kitchens'} left. Next: the marker.`
              : j.kind === 'cab'
                ? 'Drive them to the marker, and stop. Gently.'
                : 'Take it to the marker, while it is hot.',
      };
    if (j)
      return {
        title: j.title,
        text:
          j.stage === 'pickup'
            ? j.kind === 'fare'
              ? `Pick up ${first(j.giver)} by car. Your van is by your room.`
              : j.kind === 'lost'
                ? 'Look near the marker.'
                : 'Collect it at the marker.'
            : j.kind === 'letter'
              ? `Find ${BY_ID[j.who].name}. The marker moves with them.`
              : j.kind === 'round'
                ? `${j.stops.length} ${j.stops.length === 1 ? 'door' : 'doors'} left. Next: the marker.`
                : 'Take it to the marker.',
        left: j.left === null ? null : Math.ceil(j.left),
      };
    if (this.pinned) {
      const n = this.game.state.npcs[this.pinned];
      return n
        ? {
            title: `Find ${BY_ID[this.pinned].name}`,
            text: n.inside ? 'They are indoors. Wait by the door, or come back later.' : 'Follow the marker.',
          }
        : { title: 'Your mark', text: 'Follow the marker, or clear it on the map.' };
    }
    if (this.night())
      return {
        title: 'Lantern Night',
        text: 'The town is in Lantern Gardens until ten. Anyone may take the step and speak, once.',
      };
    const { title, text } = this.step();
    return { title, text: typeof text === 'function' ? text(this) : text };
  }
  events() {
    for (const e of this.game.drain()) {
      if (['gossip', 'report', 'word', 'smear'].includes(e.type) && (e.type !== 'smear' || this.game.state.heard.includes(e.a))) {
        const b = e.said?.belief;
        this.wire.push({
          a: e.a ?? e.id,
          b: e.b ?? e.to,
          mood:
            e.type === 'report' || e.type === 'smear'
              ? 'n'
              : e.type === 'word'
                ? 'y'
                : b && b.who === 'player'
                  ? b.good
                    ? 'y'
                    : 'n'
                  : b && !b.good
                    ? 'n'
                    : e.shift < -0.01
                      ? 'y'
                      : '',
        });
        if (this.wire.length > 60) this.wire.shift();
      }
      if (this.now === 'title') continue;
      this.hud.hear(e);
      if (e.type === 'caught' || e.type === 'blackout')
        this.view.snap = true; /* you wake somewhere else: cut there, not a flight through the houses between */
      if (e.type === 'crash' && e.mine) this.view.jolt(Math.min(1, e.v / 16));
      if (e.type === 'ate' && /coffee|pint|milkshake/.test(e.what) && this.view.people) {
        this.view.people.cupOn?.removeFromParent();
        this.view.people.meal = { t0: performance.now() / 1000, room: e.room };
      } // a cup in your hand for a few sips
      if (e.type === 'crash' && this.view.cars?.smoke)
        this.view.cars.smoke.dust({ x: e.x, y: .3, z: e.z }, Math.min(1, e.v / 18)); // dust and grit where they met
      if (e.type === 'crash' && e.v > 6.5)
        this.view.loose?.burst({ x: e.x, y: .8, z: e.z }, 0, 0, Math.min(26, Math.round(e.v * 1.5))); /* glass on the road */
      if (e.type === 'broke') this.view.loose?.burst({ x: e.x, y: .3, z: e.z }, e.dx, e.dz, 14, true);
      if (e.type === 'landed' && e.mine) this.view.jolt(Math.min(1, e.v / 12));
      if (
        e.type === 'slept' ||
        e.type === 'leased' ||
        e.type === 'gothome' ||
        e.type === 'evicted' ||
        e.type === 'safe' ||
        e.type === 'card' ||
        (e.type === 'trial' && e.what === 'done') ||
        (e.type === 'look' && e.cost)
      )
        this.save(); // a night's sleep, a new flat or new clothes are kept at once
      if (e.type === 'shop') {
        const p = this.game.state.player,
          r = ROOMS[p.room];
        if (r && e.kind === 'clothes') p.a = Math.atan2((r.x0 + r.x1) / 2 - p.x, (r.z0 + r.z1) / 2 - p.z);
        this.mode('shop', e);
      }
      if (e.type === 'talk') {
        if (e.id === 'odile') this.game.state.flags.toldOdile = 1;
        if (this.pinned === e.id) this.pin(null);
        this.mode('talk', e.id);
      }
      if (e.type === 'clue') {
        this.sound.play('clue');
        this.hud.mine(found(e.id, this.game.state.culprit));
        this.hud.toast(`Proof: ${e.text} Show it to the jurors.`, 'good');
        if (DOORS[this.pinned]) this.pin(null);
      }
      if (e.type === 'alibi') {
        this.sound.play('clue');
        this.hud.toast(e.text, 'good');
      }
      if (e.type === 'end') this.mode('end');
    }
  }

  /** T (or the key chosen for it) walks to the marker without further input. Any key takes over again. */
  steer() {
    const p = this.game.state.player,
      goal = this.goal();
    if (!goal || p.car || dist(p, goal) < 2 || Object.values(this.input.move()).some(Boolean)) {
      this.auto = null;
      return null;
    }
    const a = this.auto;
    if (!a.path || (a.t = (a.t ?? 0) - 1) < 0) {
      a.path = dist(p, goal) < 8 && straight(p, goal) ? [goal] : route(p, goal);
      a.t = 120;
    }
    while (a.path.length > 1 && dist(p, a.path[0]) < 1.2) a.path.shift();
    const q = a.path[0],
      d = dist(p, q) || 1;
    if (Math.hypot(p.vx, p.vz) < 0.5) a.stall = (a.stall ?? 0) + 1;
    else a.stall = 0;
    const side = a.stall > 20 ? Math.sin(performance.now() / 250) * 1.6 : 0,
      near = around(this.game, p, (q.x - p.x) / d, (q.z - p.z) / d, goal),
      { x, z } = steer(p, (q.x - p.x) / d, (q.z - p.z) / d, .45, near.people),
      to = Math.atan2(x, z);
    this.input.yaw += Math.atan2(Math.sin(to - this.input.yaw), Math.cos(to - this.input.yaw)) * 0.03;
    return { x: x - side * z, z: z + side * x, run: (a.run ?? true) && !near.close }; // a walk past people, not a charge through them
  }

  /** Several pauses of a third of a second and more, close together, mean that the machine has cut its own speed. */
  cool(ms, t) {
    if (this.now !== 'play') this.since = t;
    if (this.hot || document.hidden || ms < 350 || ms > 6000 || t - (this.since ?? t) < 30000) return;
    this.slow = (this.slow ?? []).filter((q) => t - q < 12000);
    this.slow.push(t); // the first half minute is still loading
    if (this.slow.length > 5) {
      this.hot = true;
      this.hud.toast('This computer has slowed itself down, so the picture is held at 30 frames a second.');
    }
  }
  frame(t) {
    requestAnimationFrame((n) => this.frame(n));
    // 30 pictures a second, if you ask for it or when a hot laptop has slowed itself down: less heat, and a steadier picture.
    const held = this.hot || this.options.frames === 'a steady 30';
    if (held && t - this.last < 1000 / 30 - 5) return;
    const ms = t - this.last,
      dt = Math.min(0.1, ms / 1000);
    this.last = t;
    if (dt <= 0) return;
    const { game, view, input } = this;
    const table = this.now === 'play' && inFrame(game.state, 'you');
    input.fine = table ? .32 : 1;
    input.poll(dt);
    this.touch?.update();
    if (this.now === 'play') {
      game.update(
        dt * this.options.speed,
        table
          ? input.forTable(dt, this.hud.holding?.id === 'cue:draw' || !!input.held.brake)
          : (this.auto && this.steer()) || input.forGame(!!game.state.player.car),
      );
      this.hud.hold(
        Math.min(
          .5,
          ms / 1000,
        ) /* real time: at under ten pictures a second dt falls short, and a press of a second took three */,
        !!input.held.act || !!input.held.digit || this.options.tap,
      );
      /* a long press on a number counts as one on E: it let go at once */ this.events();
      this.drive(dt);
      if ((this.clock = (this.clock ?? 0) + dt) > 20) {
        this.clock = 0;
        this.save();
      }
    } else if (this.now === 'title') {
      game.update(dt, {});
      if (game.hour() > 23) game.state.t -= 5 * 20;
      this.events();
    }
    if (this.now === 'title') view.orbit(t / 1000 - (this.opened ??= t / 1000));
    else {
      view.fade(1);
      view.follow(game, input, dt);
    }
    view.draw(game, dt, t / 1000);
    view.adapt(ms, held);
    this.cool(ms, t);
    if (this.now === 'play' || this.now === 'talk') this.hud.update(input.yaw);
    this.sound.update(game, dt, this.now === 'play', view.people);
    this.sound.voices.update(view.camera, game, dt, this.now !== 'title');
    if (this.now === 'play') this.chatter.update(dt);
  }
}

async function start() {
  const screen = $('#screen'),
    options = App.options();
  if (query.has('quality')) options.quality = query.get('quality');
  if (!QUALITY[options.quality]) {
    options.quality = suggest();
    if (options.quality === 'phone') options.frames = 'a steady 30';
  }
  screen.hidden = false;
  screen.className = 'loading';
  screen.innerHTML = '<h1>Hearsay</h1><div class="bar"><i></i></div><p>Opening the town</p>';
  const late = setTimeout(() => {
    if (screen.className === 'loading')
      screen.querySelector('p').textContent = 'Still opening the town. This computer is running slowly just now.';
  }, 12000); /* a laptop that has cut its own speed takes 20 to 30 s over what takes 8, and the bar hardly moves */
  try {
    const bar = screen.querySelector('i'),
      show = (k) => {
        bar.style.width = `${k * 100}%`;
      },
      view = await View.make($('#view'), options, (k) => show(k * .6));
    await new Promise((r) => setTimeout(r));
    const app = new App(options, view);
    await app.open((k) => show(.65 + k * .35));
    screen.className = screen.className === 'loading' ? '' : screen.className;
    window.hearsay = app;
    window.hearsay.solids = { SOLIDS };
    window.hearsay.ground = groundAt;
    document.body.classList.add('ready');
    clearTimeout(late);
    try {
      if (sessionStorage.getItem('hearsay.carryOn')) {
        sessionStorage.removeItem('hearsay.carryOn');
        window.hearsay.resume();
      }
    } catch {
      /* stay on the title */
    }
  } catch (e) {
    console.error(e);
    screen.className = '';
    screen.textContent =
      'Hearsay could not start. It needs WebGL 2 and its picture files. Try a current version of Chrome, Edge or Firefox, with hardware acceleration switched on, and reload the page.';
  }
}
start();
