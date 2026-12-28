# Testing

Everything on this page was done by software unless it says otherwise. The test laptop is an Intel Core i5-8350U with Intel UHD 620 graphics and 8 GB of memory, Windows 11, Chrome.

## Version 2.3.0, published 28 December 2026

| Check | Result | How to repeat it |
|---|---|---|
| Rules of the game, played without a screen | 432 of 432 tests pass, in one full run | `npm test` (over an hour on the laptop) |
| Drawing code | 34 of 34 pass, part of the same tests | |
| The release build in desktop Chrome with real key presses, served from the laptop | 58 of 58 checks pass, no errors in the console | `node test/browser.mjs` |
| The same on an emulated phone held sideways, played with touches | 16 of 16 checks pass, no page errors | `node test/mobile.mjs` |
| Games saved by 2.2.0 | 118 of 118 carry on with everything people remember: 60 on foot, 58 at the wheel | two from 1.0.1 are kept in `test/saves` |
| The published files | All 414 were downloaded from the public address and match the build by checksum. GitHub built the same 414 from this source | `node tools/same.mjs packed site` |
| The published address, in desktop Chrome with real key presses | 58 of 58 checks pass, no errors in the console | `SITE=https://kmt9967.github.io/hearsay/ REST=15 node test/browser.mjs` |
| The published address, on an emulated phone | 16 of 16 checks pass, no page errors | the same with `test/mobile.mjs` |
| Two games saved by 2.2.0, continued at the published address | Both carry on, one on foot and one at the wheel | |

GitHub's machines also ran the 432 rule tests on this source, from a clean copy: all pass.

**Speed on the test laptop**, from the published address at 1920x1080 on Medium (drawn at 1224x688): 31.6 pictures a second on foot, 22.6 driving, 25.0 at night, on average. A first visit fetched about 15 MB and took 18 seconds to the title.

**Beside 2.2.0**, the same saved game continued in the same street, both versions served from the laptop by turns:

| | 2.2.0 | 2.3.0 |
|---|---|---|
| From opening the page to playing, three starts each | 11.5, 12.6 and 13.8 s | 9.2, 9.1 and 28.0 s |
| Usual frame, two runs each | 33.4 and 49.9 ms | 33.4 and 33.4 ms |
| Memory used by the game's code and data | 93 MB | 119 and 128 MB |

The laptop's speed changes from minute to minute, so small differences mean nothing. The slow start is real: in five starts of 2.3.0 two took over 20 seconds, and none of the five of 2.2.0 did.

**Not tested:** real phones; Firefox, Safari, macOS, Linux and gamepads; a playtest with outside players. Nobody has listened to the new voices, music and effects.

## Version 2.2.0, published 19 December 2026

| Check | Result | How to repeat it |
|---|---|---|
| Rules of the game, played without a screen | 179 of 179 tests pass | `npm test` (20 to 40 minutes) |
| The published address, in desktop Chrome with real key presses | 24 of 24 checks pass, no errors in the console | `SITE=https://kmt9967.github.io/hearsay/ REST=20 node test/browser.mjs` |
| The published address, on an emulated phone held sideways, played with touches | 15 of 15 checks pass, no page errors | the same with `test/mobile.mjs` |
| Saved games from version 1.0.1 | 236 of 236 carry on: 170 at the wheel, 66 on foot | two of them are kept in `test/saves` |
| The published files | All 276 match the build by checksum | `node tools/same.mjs packed site` |

**Speed on the test laptop**, from the published address at 1920x1080 on Medium (drawn at 1224x688), held to 30 pictures a second because the laptop slows itself down when hot: 28.7 on foot, 26.5 driving, 27.7 at night, on average. The usual frame took 33.4 ms. The first visit took 16 to 23 seconds to load here and fetched about 26 MB.

**Run again on 20 December 2026**, with the laptop warmer and our internet connection slow (about 0.85 MB a second):

- The published address on an emulated phone: 15 of 15.
- The published address in desktop Chrome, three runs: 23, 23 and 18 of 24. In the first two only the visit to the SHOP failed, which the slowed laptop did not finish in time; on its own it passed. In the third, the page took more than 30 seconds to load again, and the steps after it failed with it. Every step that failed in one run had passed in another run or on 19 December.
- The same 276 files, checked by checksum against the published ones and served from the laptop itself: 24 of 24, at 25.7 frames a second on foot, 21.4 driving and 21.6 at night.

So on a slow connection the first visit can take over 30 seconds.

**Whole games by scripted players.** GitHub's machines played 120 whole games of this version without a screen, 20 for each kind of player (the "Balance" workflow, 20 December 2026; `npm run bots 20`):

| Player | Cleared | Exiled | Jurors won, average | Longest time stuck |
|---|---|---|---|---|
| Does nothing | 0 | 20 | 0 of 7 | 0 s |
| Only does jobs | 0 | 20 | 0 of 7 | 2.1 s |
| Finds proof, shows it to jurors | 2 | 18 | 0.75 of 7 | 1.2 s |
| Proof, then the newspaper | 2 | 18 | 1.45 of 7 | 1.2 s |
| Proof, newspaper and Lantern Night | 5 | 15 | 1.8 of 7 | 1.2 s |
| Proof, then speaks on Lantern Night | 8 | 12 | 2.55 of 7 | 1.2 s |

So the ending depends on what you do, and it is not easy. These are simple programs, not people; they say nothing about whether the game is fun.

**The public source.** GitHub also runs the 179 rule tests on the public copy of the source and checks that it builds the live game: 179 of 179 pass, 276 of 276 files match (the "Test" workflow).

**What the tests cover.** The same seed and inputs give the same game; nobody learns what they could not see or hear; descriptions stop fitting when you change clothes; every door can be reached; ten minutes of traffic without a jam, a red light crossed or two cars in one place; every vehicle's handling; crashes, rollovers and falls; the hills; every room; every sentence recorded; old saves.

**Not tested:**
- No real phone, only an emulated one.
- Firefox, Safari, macOS, Linux and gamepads.
- No structured playtest with outside players. One member of the team played development builds and reported faults, which were fixed.
- Nobody has judged by ear whether the voices sound natural. Software checked that they are clear and can be told apart.

---

# Earlier versions

Kept for the record. These numbers describe older builds, not the published one.

## Version 2.1.0, everybody speaks (18 December 2026, never released on its own)

Same laptop as below. Simulation tests: 35 of 35 pass. Browser playthrough: 18 of 18 pass, on the final build. It also checks that people answer aloud, that you speak first and that mouths move: answers began 0.11 s after your own line ended, and sounds were ready 1 to 71 ms after they were asked for.

| Picture, at 1600x900 | Drawn at | Average, walking / market / driving | 95th percentile | Ready after | Code memory |
|---|---|---|---|---|---|
| Medium | 1088x612 | 42 / 47 / 51 fps | 33 to 34 ms | 2.7 s | 82 MB |
| High | 1600x900 | 28 / 28 / 29 fps | 50 ms | 3.3 s | 94 MB |

In the browser playthrough, at 1920x1080 on Medium (drawn at 1224x688): 42 fps on foot, 42 driving, 42 at night.

**Heat.** After about 45 seconds of full load this laptop lowers its processor from about 125% of its base speed to 21%, and frames then take one second or more. The game's own memory stays flat meanwhile. This also explains the pauses described further down. After several long pauses the game now holds itself at 30 frames a second, and the option "Pictures a second" does the same by choice. An earlier run of the same playthrough, straight after a build, ran at a level 30 with 95% of frames within 34 ms, which fits that hold having come on. The report now records whether it did.

**Voices.** See [audio/VOICES.md](audio/VOICES.md): a speech recogniser heard all 5,312 lines, and a program told 23 voices apart.

Bots, `npm run bots 60`:

| Player | Games | Cleared | Exiled | Jurors won, average |
|---|---|---|---|---|
| Detective | 60 | 5 | 55 | 0.9 of 7 |
| Press | 60 | 16 | 44 | 2.3 of 7 |
| Speaker | 60 | 40 | 20 | 3.7 of 7 |
| Both | 60 | 20 | 40 | 2.3 of 7 |
| Idle, and the one who only works | 120 | 0 | 120 | 0 |

With 60 games each, differences of a few wins from the table for 0.9.0 can be chance.

## Version 2.0.0, the new graphics (17 December 2026, never released on its own)

Intel Core i5-8350U laptop, Intel UHD 620 graphics, 8 GB of memory, 60 Hz display, Windows 11, Chrome. Simulation tests: 32 of 32 pass. Browser playthrough: 17 of 17 pass.

`node tools/measure.mjs low,medium,high,ultra 8` at 1600x900, with the game free to lower its own resolution:

| Picture | Drawn at | Average, walking / market / driving | Usual frame | 95th percentile | Ready after | Code memory |
|---|---|---|---|---|---|---|
| Low | 1120x630, driving 1008x567 | 60 / 60 / 60 fps | 16.7 ms | 17 ms | 2.3 s | 59 MB |
| Medium | 1224x688 | 43 / 47 / 51 fps | 16.7 ms | 34 ms | 2.4 s | 63 MB |
| High | 1600x900 | 29 / 27 / 32 fps | 33 ms | 50 ms | 3.6 s | 75 MB |
| Ultra | 1440x810, driving 1360x765 | 24 / 27 / 26 fps | 33 ms | 51 to 67 ms | 2.7 s | 85 MB |

- The graphics chip is the limit: a held resolution and the code's own time show the processor waiting for it. A new player on this laptop is given Medium. High is meant for a better graphics chip and has not been measured on one.
- Resolution has a floor for each setting (70 to 85% of that setting's own size), so it can no longer sink to 55%. Options shows the size really drawn and the average frame rate.
- Loading times are from this machine's own disk, not over the internet. The built game is 24 MB, of which 4 MB are source maps and 19 MB pictures and models.
- For spells of 10 to 30 seconds Chrome on this laptop hands out frames only every 100 to 900 ms, on an empty page too. Runs with such a pause were repeated up to five times; one market run (High) and one driving run (Ultra) still contain one.

Everything below was measured on earlier versions with the old graphics.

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
- **No human has judged the voices.** Software checked that they are clear and different, not that they sound natural.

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
