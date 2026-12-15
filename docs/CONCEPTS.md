# Concept selection

Official criteria: Gameplay, Use of AI, Technical execution, Architecture and code (weights not yet
published). Scores are my own 1-5 judgement, made before building; they are not test results.

| # | Concept | Play | AI | Feasible | Fresh | Sum |
|---|---|--:|--:|--:|--:|--:|
| 1 | **Hearsay**: open port town where wardens know only what witnesses tell them; ends in a trial decided by what each person believes | 5 | 5 | 4 | 5 | 19 |
| 2 | Night courier racing with rival drivers that learn your routes | 4 | 3 | 5 | 3 | 15 |
| 3 | Heist planner: command a crew that argues with the plan | 4 | 4 | 3 | 3 | 14 |
| 4 | Radio host who steers a city by what is broadcast | 3 | 5 | 4 | 4 | 16 |
| 5 | Island taxi where each fare is a generated short story | 3 | 4 | 4 | 3 | 14 |
| 6 | Tow-truck turf war between simulated families | 4 | 3 | 4 | 3 | 14 |
| 7 | Detective sandbox with lying suspects | 3 | 5 | 3 | 2 | 13 |
| 8 | Smuggler boat economy with an adaptive coast guard | 4 | 3 | 3 | 3 | 13 |
| 9 | You are the city AI, one stubborn driver at a time | 3 | 4 | 3 | 4 | 14 |
| 10 | Graffiti crew against a clean-up bot that learns style | 3 | 4 | 3 | 4 | 14 |
| 11 | Storm chaser delivering power cells in a blackout | 4 | 2 | 4 | 3 | 13 |
| 12 | Roguelike getaway: a new city and crew each run | 4 | 3 | 3 | 2 | 12 |
| 13 | Street photographer whose pictures change opinions | 3 | 4 | 4 | 4 | 15 |
| 14 | Mayor on foot: fix a district by talking to people | 2 | 5 | 4 | 3 | 14 |
| 15 | Impostor among simulated townsfolk who compare notes | 4 | 5 | 2 | 3 | 14 |

**Why Hearsay won.** It turns the genre's best-known rule, the all-knowing wanted level, inside out. The AI
*is* the mechanic: witnesses, memory, gossip and belief decide the chase, the prices, the missions and the
ending. The social simulation is pure and deterministic, so thousands of games can be tested without a
browser, and it costs nothing per player to run.

**Engine: three.js.** The development laptop has an Intel UHD 620 and 8 GB of RAM, so a game that is smooth
here is smooth for judges. A web link needs no install, and the build can be tested in a real browser.
Godot was the runner-up: heavier web export and slower automated checks. Unity was ruled out on disk and RAM.
