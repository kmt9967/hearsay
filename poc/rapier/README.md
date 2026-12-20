# Rapier proof of concept (not part of the game)

`bench.mjs` builds, headless, these situations: one 1400 kg car on four ray-cast wheels with springs, flat ground, a 10 degree
ramp, a field of bumps, a wall and posts, a walker's capsule, a body of eleven capsules on ball joints thrown from a car, and a car
driven into a parked one. `node bench.mjs 30` steps it 30 times a second (the game's rate), `node bench.mjs 60` 60 times. Rapier
0.14 (`@dimforge/rapier3d-compat`, Apache-2.0), installed here only. Results from this laptop are in `docs/ARCHITECTURE.md`.
