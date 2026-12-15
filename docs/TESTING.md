# Testing

Measured on 2026-12-15 on an Intel Core i5-8350U laptop with Intel UHD 620 graphics and 8 GB of memory, Windows 11, Chrome.

## Simulation tests: 18 of 18 pass

`npm test` checks, among other things, that the same seed and inputs give the same game, that nobody learns what they could not see or hear, that descriptions stop fitting when you change, that every door can be reached, and that saves load back exactly.

## Browser playthrough: 13 of 13 pass

`npm run build && npm run browser` opens the built game in real Chrome, with key presses and clicks. It starts a game, walks, talks, opens every notebook page, finishes a job, drives, is chased, saves, reloads and reaches the hearing. Some steps set up the scene directly (the time of day, a warden's belief) so the run stays short. The full record is in `test/browser-report.json`.

### Frame times at 1920x1080, high quality

| Scene | Frames | Median | 95th percentile | 99th percentile |
|---|---|---|---|---|
| Walking by day | 481 | 16.7 ms | 16.8 ms | 16.8 ms |
| Driving | 361 | 16.7 ms | 17.0 ms | 17.2 ms |
| Night market | 292 | 16.7 ms | 16.9 ms | 33.5 ms |

The display runs at 60 Hz, so 16.7 ms is the best it can show.

## Bots: 72 complete games

`npm run bots 24` plays 24 seeds with each of three scripted players.

| Player | Result | Proof found | Jurors won |
|---|---|---|---|
| Does nothing | 24 exiled | 0 | 0 of 7 |
| Only works for money | 24 exiled | 0 | 0 of 7 |
| Investigates | 9 justice, 15 exiled | 2.6 of 4 | 2.5 of 7 |

So doing nothing never wins, and playing the case can. No bot was stuck for longer than 0.1 s.

## Not tested

- **No human has playtested it yet.** Whether it is fun, clear and fairly paced is unknown until people play.
- Firefox, Safari, macOS, Linux and gamepads.
- Sound was checked only for running without errors, not by ear.
