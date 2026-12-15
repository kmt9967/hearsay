# Architecture

```
input.js ──► main.js ──► core/game.js (the whole game, no screen)
                 ▲              │ state (plain JSON) + events
                 │              ▼
            player acts    render/  ui/  audio/   (only read it)
```

## Core (`src/core`)

| File | Job |
|---|---|
| `game.js` | Time, walking, driving, traffic, what you can do here, saving, the ending |
| `city.js` | The map, collision, line of sight, shortest routes |
| `cast.js` | 22 people, their traits and ties |
| `mind.js` | Beliefs, gossip, persuasion, verdict |
| `people.js` | Routines, meetings, reporting |
| `law.js` | Wardens |
| `jobs.js`, `case.js`, `talk.js`, `lines.js` | Work, proof, conversation, dialogue |
| `rng.js` | Seeded random numbers |

Rules that hold throughout:

- **Deterministic.** Steps are 1/30 s and all randomness comes from one seeded generator that is saved with the state. Same seed and inputs, same game.
- **The screen cannot cheat.** The interface can only choose from `actions()`, and `act()` checks the choice again.
- **State is JSON.** A save is one `JSON.stringify`. Saves carry a version, and one that does not match is refused instead of guessed at.

## Screen

- The town is one merged mesh, all people are one instanced mesh whose limbs swing in the vertex shader, and cars are two more. A frame takes 11 to 13 draw calls.
- Windows are drawn in the fragment shader from wall coordinates in metres, so there are no textures to load.
- Resolution drops when frames run long and rises again when there is room.
- The interface is HTML and CSS. Text is always inserted as text, never as markup.

## Privacy

There is no server, account, analytics or network request after loading. Saves and options stay in the browser's local storage.
