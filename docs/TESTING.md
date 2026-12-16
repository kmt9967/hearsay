# Testing

Measured on 2026-12-15 on an Intel Core i5-8350U laptop with Intel UHD 620 graphics and 8 GB of memory, Windows 11, Chrome.

Version 0.6.0.

## Simulation tests: 32 of 32 pass

`npm test` checks, among other things, that the same seed and inputs give the same game, that nobody learns what they could not see or hear, that descriptions stop fitting when you change, that every door can be reached, and that saves load back exactly. Eight of them cover what people do on their own: carrying a word, working against you, asking for money, and remembering.

## Browser playthrough: 17 of 17 pass

`npm run build && npm run browser` opens the built game in real Chrome, with key presses and clicks. It starts a game, walks, talks, opens every notebook page, finishes a job, drives, is chased, saves and reloads both on foot and at the wheel, and reaches the hearing. Some steps set up the scene directly (the time of day, a warden's belief) so the run stays short. The full record is in `test/browser-report.json`.

### Frame times at 1920x1080, high quality (0.9.0)

| Scene | Median | 95th percentile | 99th percentile | Picture resolution |
|---|---|---|---|---|
| Walking by day | 16.7 ms | 17.1 ms | 17.2 ms | 100% |
| Driving | 16.7 ms | 17.2 ms | 17.3 ms | 100% |
| Evening and night | 16.7 ms | 17.2 ms | 17.3 ms | 100% |

The display runs at 60 Hz, so 16.7 ms is the best it can show. Laptop: Intel i5-8350U, UHD 620 graphics, 8 GB. The laptop was otherwise quiet. Runs of earlier versions on the same laptop while it was busy dropped frames and lowered the resolution to 55%; see the section on pauses below.

## One whole game in real time (0.9.0)

`node tools/long.mjs` plays from the first morning to the hearing at normal speed, taking jobs, walking, talking and opening the notebook, and measures once a minute.

| | First minute | Last minute |
|---|---|---|
| Memory used by the game's code | 18.5 MB | 19.5 MB |
| Shapes on the graphics chip | 58 | 61 |
| Saved game | 13 KB | 46 KB |
| Median frame | 16.7 ms | 16.7 ms |

The run took 31 minutes at 1600x900 without errors. The median was 16.7 ms in every minute. In 4 of the 31 minutes the 95th percentile was above 20 ms, at worst 83 ms. The first attempt found a crash when the notebook was opened on Lantern Night; it is fixed, and two tests now cover it.

## Bots (0.9.0)

`npm run bots 60` plays whole games without a screen, about a second each.

| Player | Games | Cleared | Exiled | Jurors won, average |
|---|---|---|---|---|
| Detective: finds proof and shows it to jurors | 60 | 9 | 51 | 1.1 of 7 |
| Press: the same, but shows the reporter first | 60 | 25 | 35 | 2.8 of 7 |
| Speaker: the same as the detective, and speaks on Lantern Night | 60 | 34 | 26 | 3.4 of 7 |
| Both | 60 | 27 | 33 | 2.9 of 7 |

The idle player and the one who only works lost all of their 60 games. These are scripted players with one fixed plan each. They say little about how hard the game is for a person.

## Not tested

- **No human has playtested it yet.** Whether it is fun, clear and fairly paced is unknown until people play.
- Firefox, Safari, macOS, Linux and gamepads. Screen readers: the walking part of the game is visual and cannot be played with one.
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
