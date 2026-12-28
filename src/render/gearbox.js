// The engine and gearbox of the car you are in, for the rev counter and the engine's sound. Nothing here changes how the car
// drives (core/fleet.js and the tyre model do that): it reads the speed the rules give and works out which gear an automatic
// box would be in and how fast the engine would turn, so that the sound and the needle agree with each other and with the road.
import { HANDLING, kindOf } from '../core/fleet.js';
import { dry } from '../core/fuel.js';

const G4 = [.3, .52, .76, 1.05],
  G5 = [.24, .42, .6, .8, 1.05],
  G6 = [.2, .35, .5, .65, .82, 1.05];
/** Each kind's engine: tick-over and red line (rpm), cylinders (how many beats a turn, so how low it sounds), the gears as a share
 *  of top speed, how bright it sounds (filter, Hz), how much of the uneven low beat (a V8's burble, a V-twin's thump) comes with it. */
const ENGINE = {
  saloon: { idle: 700, red: 5800, cyl: 6, gears: G4, tone: 340, lump: .25 },
  sedan: { idle: 700, red: 6000, cyl: 6, gears: G4, tone: 360, lump: .2 },
  wagon: { idle: 700, red: 5600, cyl: 6, gears: G4, tone: 330, lump: .2 },
  cab: { idle: 720, red: 5600, cyl: 6, gears: G4, tone: 330, lump: .2 },
  cruiser: { idle: 650, red: 5500, cyl: 8, gears: G4, tone: 300, lump: .55 },
  limousine: { idle: 600, red: 5200, cyl: 8, gears: G4, tone: 240, lump: .3, soft: .6 },
  muscle: { idle: 800, red: 6200, cyl: 8, gears: G4, tone: 280, lump: .9, loud: 1.35 },
  roadster: { idle: 900, red: 7200, cyl: 6, gears: G5, tone: 520, lump: .15, loud: 1.1 },
  hatch: { idle: 850, red: 6800, cyl: 4, gears: G5, tone: 470, lump: .1 },
  van: { idle: 680, red: 5000, cyl: 6, gears: G4, tone: 300, lump: .25 },
  pickup: { idle: 650, red: 5000, cyl: 8, gears: G4, tone: 270, lump: .6 },
  scout: { idle: 680, red: 5000, cyl: 6, gears: G4, tone: 290, lump: .35 },
  ambulance: { idle: 620, red: 3600, cyl: 6, gears: G5, tone: 230, lump: .45, diesel: true },
  boxtruck: { idle: 600, red: 3200, cyl: 6, gears: G5, tone: 210, lump: .5, diesel: true, loud: 1.15 },
  roadbike: { idle: 1100, red: 9500, cyl: 2, gears: G6, tone: 650, lump: .3, loud: 1.1 },
  sport: { idle: 1300, red: 12500, cyl: 4, gears: G6, tone: 900, lump: .05, loud: 1.15 },
  chopper: { idle: 900, red: 5500, cyl: 2, gears: [.24, .42, .6, .8, 1.05], tone: 260, lump: 1, loud: 1.3 },
  scooter: {
    idle: 1600,
    red: 8500,
    cyl: 2,
    gears: null,
    tone: 1100,
    lump: .1,
    soft: .8,
  } /* a two-stroke single fires every turn: as often as a four-stroke twin */,
};
export const engineOf = (c) => ENGINE[kindOf(c)] ?? ENGINE.saloon;

export class Gearbox {
  constructor() {
    this.id = null;
    this.gear = 1;
    this.rpm = 0;
    this.shift = 0;
    this.load = 0;
  }
  /** `gas` is the pedal from -1 (brake or reverse) to 1. Returns this, with `gear` (0 neutral, -1 reverse), `rpm`, `load` 0 to 1 and `red`. */
  update(c, gas, dt) {
    if (!c || c.wrecked || dry(c)) {
      /* done for, or out of petrol: the engine dies */
      this.id = c?.id ?? null;
      this.rpm += (0 - this.rpm) * Math.min(1, dt * 3);
      this.gear = 0;
      this.load = 0;
      return this;
    }
    const e = engineOf(c),
      top = HANDLING[kindOf(c)]?.top ?? 20,
      v = c.v ?? 0,
      speed = Math.abs(v);
    this.red = e.red;
    if (c.id !== this.id) {
      this.id = c.id;
      this.gear = 1;
      this.rpm = e.idle;
      this.shift = 0;
    }
    const pedal = Math.max(0, v < -.2 ? -gas : gas);
    this.load += (pedal - this.load) * Math.min(1, dt * 6);
    this.shift = Math.max(0, this.shift - dt);
    let want;
    if (!e.gears) {
      this.gear = speed < .3 && pedal < .05 ? 0 : 1;
      want = e.idle + (e.red - e.idle) * Math.min(1, (speed / top) * .8 + pedal * .25);
    } // a scooter's belt: no gears, the revs follow the throttle and the speed
    else if (v < -.2) {
      this.gear = -1;
      want = e.idle + (speed / (top * .45)) * e.red * .85;
    } /* reverse: one low gear, never to the red line at the speed the rules allow */
    else {
      const at = (g) => (speed / (top * e.gears[g - 1])) * e.red,
        n = e.gears.length;
      if (speed < .3 && pedal < .05) this.gear = 0;
      else {
        if (this.gear < 1) this.gear = 1;
        const up = e.red * (.5 + .42 * this.load),
          down = e.red * (.28 + .2 * this.load); // a light foot changes up early; a heavy one holds each gear to near the red line
        if (this.gear < n && at(this.gear) > up && !this.shift) {
          this.gear++;
          this.shift = .45;
        } else if (this.gear > 1 && at(this.gear) < down && !this.shift) {
          this.gear--;
          this.shift = .35;
        }
      }
      const slip = this.gear === 1 ? pedal * e.red * .32 * Math.max(0, 1 - speed / (top * e.gears[0])) : 0; // pulling away, the box lets the engine run ahead of the wheels
      want = this.gear ? Math.max(e.idle, at(this.gear) + slip) : e.idle + pedal * e.red * .55;
    }
    want = Math.min(e.red * 1.02, want);
    this.rpm += (want - this.rpm) * Math.min(1, dt * (this.shift > .2 ? 9 : 6));
    return this;
  }
}
