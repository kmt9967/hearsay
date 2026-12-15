# The people of Saltmarrow

The code is in `src/core`: `mind.js` (beliefs), `people.js` (daily life), `law.js` (wardens), `talk.js` (conversation).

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

## Wardens

A warden chases only if a belief they hold is strong enough and fits the person in front of them. They learn by seeing, by gossip, or because a civic-minded witness walks over to report. They lose you when they lose sight of you and have checked where you were last.

## The trial

At the hearing each juror votes from their own suspicion. You are cleared by four who put you below 34%. If three or more of those agree on someone else, that person is named, rightly or not. The hearing screen shows the story that weighed most with each juror, and the path it took to reach them.

## Why not a language model?

The game needs every rumour to have a cause the player can trace, act on and beat. A language model would add cost, delay, a network connection and answers nobody can reproduce. The rules above are small enough to explain and test, and they still produce stories nobody wrote.
