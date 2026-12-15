# Testing

Measured on 2026-12-15 on an Intel Core i5-8350U laptop with Intel UHD 620 graphics and 8 GB of memory, Windows 11, Chrome.

Version 0.6.0.

## Simulation tests: 26 of 26 pass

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

## Bots: 72 complete games

`npm run bots 24` plays 24 seeds with each of three scripted players.

| Player | Result | Proof found | Jurors won |
|---|---|---|---|
| Does nothing | 24 exiled | 0 | 0 of 7 |
| Only works for money | 24 exiled | 0 | 0 of 7 |
| Investigates and makes friends | 9 justice, 15 exiled | 2.4 of 4 | 2.4 of 7 |

Making friends matters: before this player learned to ask friends to speak for it, it won 5 of the same 24 games.

So doing nothing never wins, and playing the case can. No bot was stuck for longer than 0.1 s.

## Not tested

- **No human has playtested it yet.** Whether it is fun, clear and fairly paced is unknown until people play.
- Firefox, Safari, macOS, Linux and gamepads.
- Sound was checked only for running without errors, not by ear.
