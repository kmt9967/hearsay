# Changelog

## 1.0.1: a shop you can find (17 December 2026)

- The tailor's is now called SHOP on its sign, on the map and in what people say, because a player could not tell where to change coats.

## 1.0.0: first complete release (16 December 2026)

- Speech bubbles and names no longer cover each other.
- People say different things when they have no news, and three witnesses no longer shout the same words.
- "You took a car that were not yours" now reads correctly.
- The same for "you were moving a crate", and your own figure no longer stands in the picture when it should be hidden, such as on the title screen.
- The marker disappears once you are standing on it.
- A ten-page presentation in `deck/`, built from the game and the bot results by `node deck/make.mjs`.

## 0.9.1: continuing at the wheel (16 December 2026)

- Fixed: a game saved while driving froze when it was continued. The camera asked where the car was before any car had been placed. Your saved game is not damaged and works again in this version. A new browser check covers it.

## 0.9.0: Lantern Night, and more ways to play (16 December 2026)

- **Lantern Night.** On the second evening the town gathers in Lantern Gardens. Whoever is surest it was you speaks against you, and whoever likes you most speaks for you. You may take the step once, with proof or without, and everybody in earshot makes up their own mind. Nobody's part is scripted: it follows from what they believe by then.
- It is the strongest single move in the game. In 60 games each, a scripted detective who stays away is cleared 9 times, and one who speaks is cleared 34 times.
- **Accessibility:** every key can be moved, slow work can run without holding a key, the town can run at down to half speed, messages can stay up to three times as long, high contrast, and orange and blue instead of red and green. A test keeps all text at a contrast of 4.5 to 1 or better in every choice.
- **The harbour:** boats have real hulls, and the burned Marigold shows her ribs.
- A whole game was played in real time for the first time (31 minutes, no errors, memory flat). Its first attempt caught a crash that is fixed in this version.
- The options page no longer loses its heading with the largest text.

## 0.8.0: weather and the morning paper (16 December 2026)

- **The Saltmarrow Bell comes out at eight.** Juno Reyes prints what she believes: a name if she is sure enough, the strongest story she has heard, the mood of the jury and the weather. Everyone who reads it shifts a little. Reach her the evening before and the town hears your side at breakfast.
- It changes how you win. Over 40 games each, a scripted detective who ignores the press is cleared 6 times, one who shows Juno the proof first is cleared 15 times.
- **Rain and fog.** They follow from the seed. Witnesses and wardens see three quarters as far in rain and half as far in fog, so the weather is something to plan around.
- A bot that accepted a job while standing at the door could wait for ever. Only the test bot was affected.

## 0.7.0: faces and streets (15 December 2026)

- **People look like people.** Real proportions, faces, seven kinds of hair, beards, glasses, hats, scarves, aprons and bags, so you can tell all 22 apart across a street. Knees and elbows bend, coats swing, heads nod in conversation, and shadows follow the pose.
- **Everyone has a voice.** Wordless speech made live from an oscillator, with a pitch and pace for each person that rises for a question and falls at a full stop.
- **The town is dressed.** Rounded trees, benches, planters, crates and barrels along the walls, flags over the streets, names painted on the shops, masts in the harbour, chimney smoke and gulls.
- The graphics chip has less to do: the town is drawn in sections, so what is out of sight costs nothing, only people near you are drawn, and shadows refresh every second frame.
- The automatic resolution control no longer reacts to a single slow moment, and waits longer after each drop.
- New tools: `tools/profile.mjs` times each part of a frame, `tools/count.mjs` counts triangles from fixed viewpoints, `tools/pauses.mjs` and `tools/blame.mjs` look for stalls, and `tools/listen.mjs` checks that sounds neither clip nor vanish.

## 0.6.0: people with intentions (15 December 2026)
- Friends can go and speak to a juror for you. They have to walk there and find them.
- Whoever burned the ferry works on the jury every afternoon. You can overhear it, or be told, and use it.
- People come to you: to warn you, to tip you off, to ask for money for their silence, or to accuse you in the street.
- Everyone remembers what you did to them, and greets you accordingly.
- Two new kinds of work: letters to a person who keeps moving, and rounds of four doors.
- Saves from 0.5.0 still open.

## 0.5.0: first playable version (15 December 2026)
- The town, the rumour simulation, wardens, work, the case, the hearing, and a notebook that traces every story to its source.
