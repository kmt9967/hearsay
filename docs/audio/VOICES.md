# Voices

Every line in Hearsay is spoken. This page says how the voices are made, why this way, and what has and has not been checked.

## How it works

1. The game's sentences come from templates in `src/core/speech.js` and `src/core/words.js`. `script()` in the same file lists every sentence those templates can make, for every person. There are 6,491 in version 2.2.0, because each of the 35 speakers has their own. Shared sentences exist in five ways of talking (warm, blunt, chatty, old-fashioned, formal; `src/core/ways.js`), so two people rarely say the same words.
2. `tools/voices/record.py` speaks each one with Kokoro-82M on the developer's laptop: the person's voice, the feeling of the line, and the time of each sound.
3. `tools/voices/pack.py` levels them and puts each speaker in two files (Opus, with the mouth shapes beside each line): `public/assets/voices/<id>.vox` has what they say unasked, and `<id>.more.vox` has their answers.
4. In the game, `src/audio/voices.js` fetches the first file when you come within 45 metres and the second within 13, plays the sentence they were given and nothing else, and moves their mouth from the same timings.

Because the words on screen and the recordings come from one list, the voice cannot say anything the game did not. `test/voices.test.mjs` plays whole games and fails if anybody says a sentence that is not on the list, or if a listed sentence is missing from the files.

Nothing is generated while you play. There is no key, no account, no server and no wait.

## Which engine, and why

Looked at in December 2026. "Here" means the developer's laptop: Intel i5-8350U, 8 GB of memory, no graphics card to speak of.

| Engine | Licence, as published | Speed and size | Voices and feeling | Decision |
|---|---|---|---|---|
| **Kokoro-82M** | Apache-2.0 | Tried here: about as long to make as to play | 28 English voices, which can be mixed. Gives the length of every sound, so mouths can match. Pitch, pace and loudness can be shaped | **Used** |
| Piper | Sources disagree (MIT for the old project, GPL-3.0 for its successor); each voice has its own terms | Very fast | Many voices, flatter delivery | Not used: licence differs voice by voice |
| Edge TTS | Unofficial client for a Microsoft service | Online only | Very good | Not used: no right to pass the recordings on |
| Chatterbox | MIT | Wants a graphics card with about 6 GB | Strong feeling; copies a voice from a sample | Not used: will not run here, and copying voices raises consent questions |
| Pocket TTS (Kyutai) | Weights reported as CC BY 4.0; sample voices under mixed terms | Small, runs on a processor | Copies a voice from a sample | Not used: voice terms are mixed |
| ElevenLabs | Paid service | Online | Excellent | Not used: costs money, and not needed |
| Kokoro in the browser | Apache-2.0 | Large download; too slow on a laptop like this one | As above | Not used: pauses before every answer |
| The browser's own speech | Comes with the system | Instant | Plain, different on every computer | Kept as a spare, for when a voice file cannot be fetched |

Only Kokoro was run and listened to by machine. The others were judged from their published pages: [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), [Pocket TTS](https://huggingface.co/kyutai/pocket-tts), [an overview of open engines](https://www.bitdoze.com/best-open-source-tts/), [another](https://pinggy.io/blog/best_open_source_self_hosted_text_to_speech_models/) and [engines without a graphics card](https://localaimaster.com/blog/best-tts-without-gpu).

## The cast

35 speakers, each with their own voice or mix of voices, accent, pace, pitch and melody, set in `tools/voices/cast.py`. They use all but a few of Kokoro's 28 English voices; pitch only finishes a voice, it never makes one. No voice imitates a real person, and none was copied from a recording.

Sixteen ways of saying a line (plain, warm, cold, angry, afraid, sly, glad, sad, shocked, warning, accusing, thankful, hushed, shouting, asking, doubting) change its pitch, melody, pace, loudness and stress. Each sentence has one in the list.

## In the street

- Voices come from where people stand, fade with distance, are muffled by buildings and echo a little.
- A director decides who may speak: your conversation first, then people calling to you, then talk you overhear. At most three voices at once, and nobody overheard repeats a line within 75 seconds.
- Music, effects and the town step back while somebody speaks to you.
- Separate volumes for dialogue, music, effects and the town; subtitles and your own character's voice can be switched off.

## Everything else you hear

Steps on stone, road, grass and planks, engines, doors, rain, thunder, wind, waves, birds, workshops, the wardens' siren and all music are made by `src/audio/audio.js` and `src/audio/town.js` while you play. No sound file from anywhere else is used.

## What was recorded, and how it was checked

Version 2.2.0 has 6,491 sentences by 35 speakers, in 57 files of 66 MB together. Each file is fetched only when you come near that person.

The checks below were run on 18 December 2026 on the first 5,312 sentences by 27 speakers. The 1,179 added since (the shopkeepers in the east, more passers-by and new lines for the others) have not been through the speech recogniser. `test/voices.test.mjs` checks that every one of the 6,491 is in the files.

| Check | Result |
|---|---|
| Does every line say its words? Whisper, a speech recogniser, heard all 5,312 (`listen.py`) | 96.9 to 100% of words matched, depending on the speaker. 67 lines were looked at again: most are spellings ("any more", "anymore") or words that sound alike ("ferry", "fairy") |
| What that found | One badly built sentence ("how tired they're of being asked"), now put right, and one unclear "Oi!" from Bram, now "Hey, hey!". Both new recordings were heard again |
| Can the voices be told apart? A program learned 23 of them from half of up to 80 lines each and guessed the speaker of 901 others (`whois.py`) | All 901 right. With only a coarse description of each voice, 94.3%. With pitch and melody alone, 47.9%, so the voices differ in more than pitch. With the names shuffled, 4.2%, which is luck. The other four speakers have too few lines for this test |
| Closest pair | Crane, the harbourmaster, and the oldest warden |

These are checks by software. They show that the words are clear and that the voices differ. They cannot show that a voice sounds natural or well acted, and **nobody's ears have judged that yet**.
