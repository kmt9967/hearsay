# Hearsay

**An open town where the only wanted level is what people say about you.**

The ferry Marigold burned, and you were the last one seen on the quay. At noon on day 4, seven townspeople vote on whether you stay. They do not judge what happened. They judge what they believe.

Nobody in Saltmarrow knows anything they have not seen or been told. Take a car with no one watching and it never happened. Take it in front of the fishmonger and half the market will know by noon, with the colour of your coat wrong. Wardens chase the description they were given, so a change of coat can end a chase, and a juror can be won over by a story that reached them through three other people.

![Hearsay at night](docs/images/night.png)

**[Play it in your browser](https://kmt9967.github.io/hearsay/)** · **[Watch the video, 2 minutes](https://youtu.be/2TlQYor8WTk)** · [Presentation (PDF)](deck/Hearsay.pdf) · [Releases](https://github.com/kmt9967/hearsay/releases)

## Play

You need a computer with a keyboard and mouse or a gamepad, and a browser with WebGL 2 (current Chrome, Edge or Firefox). A full game takes about 25 minutes, and every game has a different culprit.

| Key | What it does |
|---|---|
| W A S D, mouse | Walk or drive, look around |
| Shift | Run |
| E | Do the first thing on offer. Hold it for slow work |
| 1 to 9 | Choose another thing on offer |
| Space | Handbrake |
| Tab, M | Notebook, map |
| T | Walk to the marker by yourself |
| Esc | Pause |

Every key can be changed. Other options: text size, high contrast, orange and blue instead of red and green, how long messages stay, a slower town (down to half speed), slow work without holding a key, a calm camera, look speed, inverted look, always run, sound, music and picture quality.

On the second evening the town gathers for Lantern Night, and you may take the step and speak to all of them at once:

![Speaking on Lantern Night](docs/images/lantern-night.png)

## Run it yourself

Needs Node 22 or later.

```
npm install
npm run dev        # http://localhost:5178
npm run build      # writes dist/, which any static host can serve
npm test           # simulation tests
npm run bots 24    # 144 complete games played by scripted players
npm run browser    # plays the built game in real Chrome and measures frame times
```

## How AI is used

**In the game.** All 22 people are agents. Each has their own beliefs, with a confidence, a source and a severity; a view on each of five possible culprits; and traits for how sharp, talkative, civic and warm they are. They witness, gossip, distort, forget, report and change their minds. The Wire in your notebook shows this live and traces any story back to whoever saw it first. This is a simulation written for the game, not a language model, so it runs offline, costs nothing to play and gives the same result for the same seed and inputs. [docs/AI.md](docs/AI.md) has the details.

**To make the game.** Claude Opus 5.5, working through Claude Code, did the design, code, dialogue, shaders, sound synthesis and tests, directed by Talal Khawaja (team Teqprotech).

| Tool | What it did |
|---|---|
| Claude Opus 5.5 in Claude Code | Design, code, writing, tests and documentation |
| three.js | 3D rendering library |
| esbuild, playwright-core | Bundling and browser testing |

No image, model, voice or music generator was used. The town, people, portraits, sounds and music are all made by the code in this repository.

## How it is built

`src/core` holds the whole game as a deterministic simulation with no screen; its state is plain JSON. `src/render`, `src/ui` and `src/audio` only show it. The same core runs in the browser, in the tests and in the bots. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the [design document](docs/DESIGN.md).

## Measured results

On an Intel i5-8350U laptop with Intel UHD 620 graphics and 8 GB of memory, in Chrome at 1920x1080 on high, version 0.9.0: 16.7 ms median frame time (60 FPS) walking, driving and at night, at full resolution. When the laptop is busy the game lowers its own picture resolution, down to 55%, to stay smooth. This laptop also freezes any full-screen 3D page now and then, even an almost empty one, so longer pauses were seen in some runs. [docs/TESTING.md](docs/TESTING.md) has the numbers and how they were measured.

## Limits

- No human playtest has been recorded yet. Balance comes from scripted players only.
- No touch controls, so it does not play on phones.
- English only. No voice acting: speech is text with murmured sound.

## Licence

Code is [MIT](LICENSE). Fonts are Bricolage Grotesque and Atkinson Hyperlegible, both under the SIL Open Font License. See [docs/ASSETS.md](docs/ASSETS.md).
