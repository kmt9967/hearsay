# Testing

Measured on 2026-12-15 on an Intel Core i5-8350U laptop with Intel UHD 620 graphics and 8 GB of memory, Windows 11, Chrome.

Version 0.6.0.

## Simulation tests: 28 of 28 pass

`npm test` checks, among other things, that the same seed and inputs give the same game, that nobody learns what they could not see or hear, that descriptions stop fitting when you change, that every door can be reached, and that saves load back exactly. Eight of them cover what people do on their own: carrying a word, working against you, asking for money, and remembering.

## Browser playthrough: 13 of 13 pass

`npm run build && npm run browser` opens the built game in real Chrome, with key presses and clicks. It starts a game, walks, talks, opens every notebook page, finishes a job, drives, is chased, saves, reloads and reaches the hearing. Some steps set up the scene directly (the time of day, a warden's belief) so the run stays short. The full record is in `test/browser-report.json`.

### Frame times at 1920x1080, high quality

| Scene | Median, 0.5.0 | 95th percentile, 0.5.0 | Median, 0.6.0 | 95th percentile, 0.6.0 |
|---|---|---|---|---|
| Walking by day | 16.7 ms | 16.8 ms | 16.7 ms | 33.4 ms |
| Driving | 16.7 ms | 17.0 ms | 16.7 ms | 33.5 ms |
| Night market | 16.7 ms | 16.9 ms | 16.8 ms | 33.6 ms |

The display runs at 60 Hz, so 16.7 ms is the best it can show. During the 0.6.0 runs the laptop had about 1.2 GB of memory free and a remote-desktop program was active, and some frames were dropped. An earlier 0.6.0 run was worse while driving (33.3 ms median, with pauses over a second). The scene and draw calls are the same in both versions, and one simulation step takes 0.04 ms on average, so we think the other load caused it. We have not repeated the test on a quiet machine.

## Bots (0.8.0)

`npm run bots` plays whole games without a screen, about a second each.

| Player | Games | Cleared | Exiled | Jurors won, average |
|---|---|---|---|---|
| Idle: does nothing | 24 | 0 | 24 | 0 |
| Worker: only takes jobs | 24 | 0 | 24 | 0 |
| Detective: finds proof and shows it to jurors | 40 | 6 | 34 | 1.5 of 7 |
| Press: the same, but shows the reporter first | 40 | 15 | 25 | 2.6 of 7 |

So doing nothing never wins, honest work alone never wins, and the morning paper is worth planning for. These are scripted players with one fixed plan each. They say little about how hard the game is for a person.

## Not tested

- **No human has playtested it yet.** Whether it is fun, clear and fairly paced is unknown until people play.
- Firefox, Safari, macOS, Linux and gamepads.
- Sound was checked only for running without errors, not by ear.

## Pauses on the test laptop (0.7.0)

Some browser runs showed pauses of one to several seconds. What was checked, with the tools in `tools/`:

| Question | Result |
|---|---|
| Is our own code slow? | No. Drawing took at most 9 ms of our code's time during any pause (`pauses.mjs`, 300 s) |
| Does an empty page without 3D pause too? | No: 0 pauses in 300 s, while the game beside it had 95 |
| Does an almost empty 3D scene pause? | Yes: 3, 5 and 20 pauses in three runs of 55 s (`blame.mjs`) |
| Does the game always pause? | No: 0, 10, 10 and 0 pauses in four runs of 55 to 60 s |

So this laptop stalls on any full-screen 3D from time to time, and frame rates from it are only a rough guide. 0.7.0 gives the graphics chip less work. From five fixed viewpoints it draws 60,000 to 175,000 triangles including shadows, and 31,000 to 89,000 on the frames without a shadow refresh (`count.mjs`). It has not been measured on another computer.

Sound levels were checked by software only (`listen.mjs`). Nobody has judged the voices by ear yet.
