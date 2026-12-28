# The people of Saltmarrow

This page explains the AI **inside** the game. It is a rule-based simulation written for Hearsay. No language model runs while you play. (How generative AI was used to **make** the game is in the [README](../README.md#how-ai-is-used), and the voices are explained in [audio/VOICES.md](audio/VOICES.md).)

The code is in `src/core`: `mind.js` (beliefs), `people.js` (daily life), `will.js` (intentions and memory), `law.js` (wardens), `talk.js` (conversation).

Two kinds of people live in town:

- **22 townspeople with minds.** Seven of them are the jury, four are suspects, four are wardens. Everything on this page is about them.
- **90 passers-by, and the shopkeepers.** They have homes, work, lunch and errands, step out of the way and react to crashes, but keep no beliefs of their own. A passer-by who saw you do something may tell the next townsperson they meet.

```
 something happens ──► who could see it? ──► BELIEF: what, how bad, how sure, who, and from whom
                        distance, light,          │
                        rain, sharp eyes          ├──► told to the next person they meet (trusted? exaggerated? colour wrong?)
                                                  ├──► how they greet you, what they charge, whether they report you
                                                  ├──► errands: argue for you, work against you, ask for money
                                                  └──► suspicion over five names ──► the jury's vote
```

## Facts and beliefs

When something happens in the street, the simulation records a **fact**. No character can read facts. Everyone who could see it forms a **belief**: their own version, with

- how sure they are, from distance, light and how sharp-eyed they are
- how bad they think it was
- who did it: your name if they were close or know you, otherwise a coat colour or car paint
- where they got it: "I saw it" or the person who told them

A description fits you only while you fit it. That one rule gives disguises, mistaken identity and bad luck without any special cases.

## Talk

People keep daily routines and stop to talk when they meet. A speaker passes on whatever is most on their mind that the listener has not heard from them. How much the listener accepts depends on trust, which is higher between people with a tie. Careless speakers sometimes make a story bigger or get the colour wrong.

The two also drift together on who burned the ferry. Each person spreads their suspicion over five names: you and the four suspects. Somebody who has seen proof is **firm**: they move others more and are moved less. This is why one convinced juror can turn another while you sleep.

Beliefs fade. What people saw themselves fades more slowly than what they heard.

## Intentions

People also act on what they believe. An errand overrides their routine, and they have to walk there: if they never reach the other person, nothing happens.

| Who | What sends them | What they do |
|---|---|---|
| A friend who doubts your guilt | You asked, once a day | Finds the juror you named and argues for you |
| Whoever burned the ferry, and any suspect who cannot stand you | Every afternoon | Works on the juror who doubts your guilt the most |
| Somebody who saw you do wrong and can be bought | Seeing you again | Asks for money. Refuse, or make them wait, and they go to a warden |
| Somebody who likes you | A warden holds a description that fits you | Comes over to warn you |
| A close friend | The afternoon before a suspect's evening walk | Tells you where that suspect goes |
| Somebody who hates you | Seeing you in the street | Accuses you aloud, and everyone near them hears it |

If you stand close enough to overhear a suspect talking to a juror, or the juror likes you enough to mention it, you can tell others who is so keen to blame you. An innocent suspect who dislikes you may do the same thing, so it is a hint and not proof.

## The morning paper

At eight each morning Juno Reyes prints the Saltmarrow Bell from her own mind, with no script behind it. If she is at least 30% sure of a suspect (50% if it is you) she prints the name, and every reader moves a little towards it. How far depends on how open each of them is. She also prints the strongest story she has heard in the last day, which then exists in every head with her as its source, so the Wire can trace it. Win her over and the paper works for you. Ignore her and it may not.

## Lantern Night

On the second evening the thirteen or so people without other business walk to the gardens. Three speeches can happen, and none of them is fixed:

- **Against you:** the person present who is surest it was you, weighted by how readily they talk. If nobody there is sure enough, nobody speaks.
- **For you:** the person present who likes you most, if anybody does and they doubt your guilt. They name whoever they themselves suspect.
- **You:** once, with your proof or only your word. Your word counts for more with people who already like you, and works against you with those who cannot stand you.

Every listener is moved separately, by how far they trust the speaker and how settled they already are. Suspects keep their own appointments that evening, so there is a choice: follow one of them, or speak.

## Weather

Rain and fog come from the seed. They scale how far people can see: 75% in rain, 50% in fog. That decides who witnesses what, and so what the town talks about.

## Memory

Each person keeps up to eight memories of what you did to them: work done or botched, a lie, a gift, a car taken, being run over. Memories are separate from beliefs, so they are never gossip. The strongest one shapes how they greet you. Small kindnesses fade in a day or so; an injury lasts for days.

## Wardens

A warden chases only if a belief they hold is strong enough and fits the person in front of them. They learn by seeing, by gossip, or because a civic-minded witness walks over to report. They lose you when they lose sight of you and have checked where you were last.

## The trial

At the hearing each juror votes from their own suspicion. You are cleared by four who put you below 34%. If three or more of those agree on someone else, that person is named, rightly or not. The hearing screen shows the story that weighed most with each juror, and the path it took to reach them.

## Why not a language model?

The game needs every rumour to have a cause the player can trace, act on and beat. A language model would add cost, delay, a network connection and answers nobody can reproduce. The rules above are small enough to explain and test, and they still produce stories nobody wrote.
