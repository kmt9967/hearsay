# Architecture

Hearsay is two programs that meet in one place. A **simulation** decides everything that happens and knows nothing about screens. A **presentation** layer draws it, speaks it and passes on what the player wants. They share a plain JSON state and a list of events.

```
 keyboard, mouse,       ┌───────────────────────── src/core ─────────────────────────┐
 gamepad, touch         │  game.js: one fixed step, 1/30 s, seeded random numbers    │
      │                 │                                                            │
   input.js ─ intent ──►│  people  minds  will  law │ traffic  walkers │ body  cars  │
      ▲                 │  daily   beliefs errands  │ lights, lanes    │ falls tyres │
      │                 └───────┬──────────────────────────────┬─────────────────────┘
   main.js                state (plain JSON)              events: "gossip", "crash", ...
   modes, frame loop,           │                              │
   saving                       ▼                              ▼
                     src/render  src/ui  src/audio      read only: nothing here can change the rules
```

The same core runs in three places: in the browser, in `npm test`, and in the scripted players of `tools/bots.mjs`, which play whole games without a screen.

## Rules that hold everywhere

- **Deterministic.** Steps are 1/30 s and all randomness comes from seeded generators that are saved with the state. Same seed and same inputs, same game.
- **Two sets of dice.** Traffic, passers-by and side activities have their own generator (`roads.js`), so they can be changed or switched off without changing what the story's people do. A test checks this.
- **The screen cannot cheat.** The interface may only choose from `actions()`, and `act()` checks the choice again.
- **State is JSON.** A save is one `JSON.stringify` into the browser's local storage. Saves carry a version. `migrate.js` brings saves from the first public version into today's town, and `test/saves.test.mjs` loads two real ones.
- **One source for what you see and what stops you.** `tools/solids.mjs` works out every solid lamp, tree, bench and railing from the drawing code itself, so the two cannot drift apart.
- **One list for what is written and what is said.** The game's sentences and the voice recordings come from the same list (`speech.js`). A test plays whole games and fails if anybody says a sentence that was not recorded.

## The simulation, `src/core`

| Part | Files | Job |
|---|---|---|
| The loop | `game.js`, `rng.js`, `migrate.js` | Time, what you can do here, saving, the ending |
| The social world | `cast.js`, `mind.js`, `people.js`, `will.js`, `law.js`, `paper.js`, `night.js` | Who people are, what they believe, whom they meet, what they decide to do about it, the wardens, the newspaper and Lantern Night. See [AI.md](AI.md) |
| The case and work | `case.js`, `jobs.js`, `talk.js` | Four ways to find the truth, work for hire, conversation |
| Words | `speech.js`, `lines.js`, `words.js`, `ways.js`, `greets.js`, `street.js`, `scenes.js`, `counter.js` | What everybody says and how each of them puts it |
| The map | `city.js`, `land.js`, `rooms.js`, `solids.js`, `solids-data.js` | Streets, buildings, hills, interiors, collision, line of sight, shortest routes |
| Traffic and crowds | `roads.js`, `traffic.js`, `motorists.js`, `walkers.js`, `crowd.js`, `clearance.js` | Lights and stop signs, drivers, passers-by, people as solid bodies |
| Vehicles | `fleet.js`, `chassis.js`, `ride.js`, `roll.js` | Twenty kinds of vehicle, a tyre model with weight transfer, two-wheelers that lean, rollovers, damage |
| Bodies and things | `body.js`, `loose.js` | Jumps, vaults, falls, tumbles; bins and crates that fly |
| Daily life | `commute.js`, `atwork.js`, `calls.js`, `crew.js`, `strollers.js`, `bus.js`, `doorsteps.js`, `halls.js`, `signals.js` | Driving to work, news told at work, friends who call, the building site, people out walking, the bus, front doors, the doors of the big buildings, WALK signs |
| Places that work | `homes.js`, `living.js`, `shops.js`, `booths.js`, `parking.js`, `decks.js`, `keep.js`, `fuel.js`, `forecourt.js` | Houses to enter and rent, shops, the car park, cars you own, petrol |
| The sea and the street | `bay.js`, `sea.js`, `puddles.js`, `fixtures.js`, `seats.js`, `steps.js`, `doors.js` | Swimming, splashes, things at the kerb that give way, benches, stairs, ways into a vehicle |
| Extras | `outings.js`, `wardrobe.js`, `weather.js`, `pool.js`, `tunes.js`, `pianist.js` | Time trials, postcards, clothes and haircuts, weather, pool, music you can ask for |

## One frame

1. `input.js` (or `ui/touch.js`) turns keys, mouse, pad or thumbs into the same small set of intentions.
2. `game.update()` runs as many fixed steps as the time that passed needs.
3. `main.js` hands the new events to the interface, the sound and the street's chatter.
4. `view.js` draws the state. Cars are drawn between the last two steps, so motion is smooth at any frame rate.
5. If frames run long, the picture's resolution drops a little, never below a floor for each setting.

## From source to the live game

`tools/build.mjs` bundles `src` with esbuild. `tools/site.mjs` packs the result without source maps and writes a checksum of every file to `version.json`. The packed copy in `site/` is what the public address serves. On every push, GitHub builds this source again and `tools/same.mjs` checks that the result is the copy in `site/`, file by file.

The code is kept in Prettier's layout (130 columns) with short file-level comments that say why, not what.

## Screen

- **Town.** `town.js`, `houses.js` and `props.js` build every block twice, in full and simplified. `world.js` shows the full one only near you and builds it the first time you come close. One material draws all of it from a stack of 16 photographed surfaces (`materials.js`); tints, dirt and shade are stored per corner.
- **Windows** are panes with a furnished room worked out behind them in the shader, so you can look in at an angle.
- **Baked light.** `tools/bake.mjs` works out how much sky each spot sees and which lamps reach it. Every material reads that one picture.
- **People.** 23 skinned bodies with 46 bones and three levels of detail (`figures.js`). Clips are blended by what the game says a person is doing; arms and legs also reach for seats, wheels and the ground.
- **Cars.** Instanced: however many there are, each kind takes a few draw calls (`motors.js`). Wheels turn and steer, bodies lean, doors open.
- **Trees** are leaf cards near you and pictures of those trees on the hills (`trees.js`).
- **Film.** On high and ultra: shade in corners (ultra only), glow, colour grading, and a mirrored picture for wet streets and the sea (`film.js`).
- **Writing** on shops, posters and street signs is one picture painted at the start (`lettering.js`).
- **Camera.** `view.js` follows, keeps out of walls, leads a moving car, and frames both faces in a conversation.
- **Picture settings** are in `assets.js`. A new player gets one suggested by the name of their graphics chip. Resolution drops when frames run long, but never below a floor for each setting, and Options shows the resolution really drawn.
- The interface is HTML and CSS. Text is always inserted as text, never as markup.

## Privacy

There is no server, account, analytics or network request after loading. Saves and options stay in the browser's local storage.

## Why no physics engine (December 2026)

We asked whether to move to a physics engine (Rapier, cannon-es or Ammo) for collisions, ragdolls and car handling. For now, no:

- **What the game needs** is collision on a flat town, seen from above. That means people and car bodies as circles, and props and houses as boxes, plus height for jumps, falls and things you can stand on. Plain arithmetic does this in `solids.js`, `body.js` and `crowd.js` for well under a millisecond a step.
- **Same input, same game.** Rapier can be made deterministic, but only with its special build. Every saved game, test bot and replay depends on this.
- **The tests run whole games in Node at hundreds of times real speed.** About 60 tests and three bot styles do this. A WASM engine would slow every one of them and add about 1.5 MB to load on phones.
- **Ragdolls are for looking at only.** The game decides where a fallen body is and for how long. The limp limbs are a small verlet ragdoll in `render/ragdoll.js`: 15 points, 24 sticks, ground and walls. It never feeds back into the rules, so it may differ from frame to frame.
- **When to look again:** M3, car handling (suspension, weight transfer, damage). Then build Rapier's ray-cast vehicle as a separate proof of concept and compare it with the current model before changing anything.

**Car handling, looked at again (18 December 2026).** Cars felt like boxes sliding on the ground, so driving now
runs on a tyre model in plain code, `src/core/chassis.js`: two axles, mass and a moment of inertia per kind, weight that
moves between the axles under braking and acceleration, a friction circle per axle (grip spent pushing along is not there
for cornering), slip angles, a handbrake that locks the rear, and collision impulses at the contact point so a blow near a
car's end spins it. Why not Rapier's ray-cast vehicle:
- On flat ground it would compute the same thing (four wheels, spring, slip), at the cost of the WASM build, a second world
  to keep in step with the game's own, and determinism only with the special build.
- What it would add over this model is terrain: rolling down hills, jumps off ramps, rollovers. The town is flat, and
  walking, sight lines and collisions all assume it. **No Rapier proof of concept was built this time.** The trigger to
  build one was the map expansion with hills: try Rapier's vehicle and its rigid bodies there, in a separate
  branch, and compare.

**Rapier, built and measured (19 December 2026).** To have evidence rather than an opinion, `poc/rapier/bench.mjs`
builds the same situations in Rapier 0.14 and measures it headless on this laptop (Node 22). Each figure is from one run.

| What | Rapier at 30 steps/s | Rapier at 60 steps/s | Hearsay's own physics |
|---|---|---|---|
| Steady 22 m/s on flat ground: body pitch/roll change per step | 0 | 0 | 0 in the rules; the shake players saw was in the drawing (below) |
| Over 36 cm humps | drives over, tilts up to 11 degrees | 16 degrees | no humps: the town is flat |
| 10 degree ramp, brakes on the slope | the car ended on its roof (not investigated further) | same | no slopes |
| Full lock at 30 m/s | slides, does not roll over | same | slides; no rollovers |
| Car into a parked car at 20 m/s, off centre | parked car thrown at 10 m/s, spun 0.6 rad/s; bodies sank **0.60 m** into each other | 0.27 m | pushed apart within the step; spun by the impulse at the contact point |
| Walker struck at 15/30/45 m/s, with and without continuous detection | never missed | never missed | never missed (swept test) |
| Body thrown from a car at 20 m/s (11 capsules, ball joints) | lowest point **0.25 m under the road**; still moving after 8 s | 0.11 m under; still moving | held on the street (feet 7 cm or more above it in the browser test) |
| Same inputs twice | identical | identical | identical |
| A town: 40 cars on springs, 80 walkers, one tumbling body | **5.1 ms a step** (15 % of a core) | 3.9 ms a step, 230 ms a second of play | the whole game, story and all: about 1.1 ms a step |
| Download | +0.76 MB gzipped | | nothing |

**Decision: stay with Hearsay's own physics, for now.** The evidence:
- The moving-car glitch was not a physics fault. The rules stepped 30 times a second; the picture chased each step with a smoothing
  filter, so at 30 to 50 pictures a second the drawn car moved unevenly, and the body's springs and the wheels were driven by those
  uneven moves. Rapier would have had the same fault. Fixed by drawing cars between the last two steps (`game.pose`); measured with
  the browser test "drives the van".
- At the game's 30 steps a second, Rapier's bodies sank deep into each other (0.6 m car into car) and the thrown body went 25 cm
  under the road: the very sinking seen in playtesting. 60 steps a second halves that and doubles the cost.
- A town's worth costs about 5 ms a step on this laptop before anything is drawn; phones are several times slower. The 30 fps
  mobile target would not hold.
- What it does well: cars on uneven ground and slopes. That is where it would earn its place, if the bigger map gets hills
  (now built). A **hybrid** is the realistic next test then: Rapier only for the player's car and anything within a few metres of
  a crash, at 60 steps a second, with the rest of the town on the cheap rules.

Movement clips: the Rocketbox library (MIT) has no jump, fall, roll or get-up clips, only crouch-in, crouch and crouch-out. So:
- jumps and rolls are poses worked out in code;
- landings use the crouch;
- getting up blends from the ragdoll into crouch-out.

Mixamo was ruled out because it needs an Adobe account and its terms forbid passing on the raw files. Quaternius' Universal Animation Library (CC0) has the missing clips but would need retargeting to these skeletons. It is the next option if the code-built moves are not good enough.
