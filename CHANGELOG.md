# Changelog

## 2.2.0: a solid town (19 December 2026)

- **Games saved in 1.0.x carry on here.** A car left in a yard that has since filled up is brought out to the nearest street.
- **Full credits and licence texts** for every car, motorcycle, bicycle and font are in `credits.txt`.
- **The town is about four and a half times bigger.** Six new blocks of streets to the east and a stretch of hills to the north you can walk and drive into. Walkable ground went from about 91,500 m² to about 406,000 m², and road from about 4.4 km to about 8.6 km.
  - **East side, five districts:**
    - **The Heights:** flats, condos and townhouses.
    - **The Avenue:** a bank, offices, the Grand Hotel and a parking garage you can walk in among the columns.
    - **The Strip:** a diner, a supermarket, a motel, shops, a petrol station and a tyre shop.
    - **The Yards:** warehouses, a factory and a container quay.
    - **The Beach:** a beach hotel, a seafood shack and sand down to the water.
  - **Ridge Road** leaves the top of Middle Street, climbs about 40 m into the hills at no more than 12%, crosses a 12 m ravine on a bridge, and comes back down to the top of Seaview Avenue. Along it are a lookout above the creek, two farms with fenced paddocks, two cabins and about 1,500 trees, each solid at the trunk.
  - **Hills you feel:** cars tilt with the road, slow going uphill and run faster downhill. A car you jump out of on a steep slope rolls away; one you stop and get out of keeps its handbrake on. The camera rides up and down with the ground.
  - **The map** shows the hills, the road and the places along it. Click anywhere in the hills to mark a spot to head for.
  - Most new east buildings are fronts only; the ones you can enter are below.
- **Six new places to walk into, with people who talk:** the Moonlight Diner (Dot), Freshway Grocery (Gus), the Grand Hotel (Vera), the Strip Outfitters for clothes and haircuts (Sal), the Oyster Shack (Nico), and a flat on Linden Court you can rent for good, with a bed and wardrobe. Staff remember regulars, and say so when the town suspects you.
- **Work in the east:** carry meals for Dot, supplies for Gus, or drive a hotel guest for Vera.
- **Time trials** on Ridge Road, around town and on the quay, with bronze, silver and gold times. **Twelve postcards** are hidden about town and in the hills.
- **A busier town:** 16 more people who live and work in the east, some of whom go running in the morning and evening.
- **Driving display:** your speed, the state of the car, the district you are in, and a route to your marker along the streets.
- **Cars roll over.** Slide sideways into a kerb or a low wall fast enough and the car goes onto its side or its roof; tall ones go over more easily. Get out and heave it back onto its wheels. Over a crest in the hills at speed, a car leaves the ground.
- **More crash damage:** breaking glass you hear and see, and a door that no longer shuts after a hard knock in the side.
- **Things in the street move:** bins, crates, boxes and cones go flying when you drive or walk into them, and crates break.
- **Bram tunes cars:** an engine tune, better tyres, and paint, for your van or a car you bought.
- **Leaves right at the camera thin out,** so it no longer ends up looking at the inside of a tree.
- **Fixed: on a phone, anything you had to hold a button for never finished,** including searching the wreck. Keep your thumb on Use, or on the prompt itself.
- **Fixed: people walked on the spot against a garden fence** or between a tree and a parked car. They now leave a garden by its gate, and step aside when they are getting no nearer.
- **Fixed: a bicycle at a stop line could drift into the car beside it.**
- **Fixed: people walked into the backs of buildings** that stand behind a forecourt, and got stuck at trolleys and benches.
- **Fixed: a fast car pushing into a passer-by counted as a shove,** not as knocking them down. It is now a knock-down and a misdeed, as it always should have been. The bug came in with the keep-people-out-of-cars fix earlier in this version.
- **Fixed: two traffic cars could drive into the same junction and sit inside each other.** A fast car, usually a patrol car on a call, didn't look for crossing traffic until it was too close to stop. Drivers now look from as far back as they need to stop, and see a fast car coming from further off.
- **Street lighting remade for the bigger town.** The picture of the lamp light and wall shading is made in advance, and it was still the old town's, stretched. It now fits, and a test fails if the town changes and the picture doesn't. (`node tools/bake.mjs` remakes it.)
- **The hills are smooth.** Their colours and shading ran in hard-edged squares; now they blend.
- **Shadows start closer to the feet** of whatever casts them, and are a little sharper.
- **Trees and cars out of view are no longer drawn,** which pays for most of what the bigger town costs.
- **Browser checks can rest the laptop:** `REST=20 node test/browser.mjs` pauses before each check. This laptop cuts its processor to about a fifth of its rated speed after a short spell of 3D, and then timed checks fail in any version of the game.
- **Motorcycles, a moped and bicycles you can ride.** Six licensed models: a street motorcycle, a sports motorcycle, a cruiser, a moped, a bicycle and a mountain bike. Seven stand about town (the bicycles are the town's, free to ride; the others are somebody's), and five more go by in traffic. They lean into turns, wobble when slow and put a foot down when stopped; bicycles are pedalled; a hard knock throws you off and the bike slides on and falls over. Green and orange diamonds mark them on the maps.
- **Traffic cars are thrown by a crash** instead of stopping dead: hit one hard and it slides, spins and stops where the blow sent it; it is towed away later, once you have gone.
- **Dust where cars crash, and a clatter when a bumper comes off.**
- **Fixed: moving cars shook.** The rules move cars 30 times a second; the picture chased each move, so whenever the picture rate and the rules fell out of step the car moved unevenly, and the springs, wheels and steering, worked out from those moves, shook. Cars are now drawn between the rules' last two steps, the camera follows the same position, and shadows keep up with moving cars. Measured on this laptop: the drawn speed changed 1.9 m/s from one picture to the next, now 0.15.
- **Fixed: tilted wheels.** Six of the licensed car models were posed with their front wheels turned 20 to 30 degrees, and the game draws that one wheel at every corner, so all four stood skewed and wobbled as they rolled. The model tool now squares each wheel on its axle; a test checks every model, and `tools/inspect-cars.mjs` photographs all fourteen.
- **Fixed: people walked through cars.** The story's people and passers-by had no collision with car bodies. Now nobody stands inside a car, people walk round a parked one, and a car crawling into someone moves them aside (they tell you so).
- **Cars drive on tyres.** Weight moves forward under braking and back under power, each axle grips up to a limit, and past it the car runs wide or its tail steps out. The handbrake swings the tail round. A muscle car slides under power; a box truck leans and runs wide. Rain takes grip away.
- **Crashes spin cars.** A blow lands where the cars meet, so hitting a parked car near its end spins it round, and through the middle pushes it straight. Heavier cars move less.
- **Suspension you can see.** The body pitches and rolls on its springs with a little bounce, while the wheels stay upright on the road.
- **Flat tyres.** A side stove right in punctures the back tyre there: the car is slower and pulls. Bram mends it.
- **A real crash startles people** who saw it: they turn to look, and a bad one sends them back from it.
- **Your room and the Warden Post are rooms you walk into**, at any hour. At home: sleep in the bed, and a wardrobe that shows only what you own, free to change. At the Warden Post: an off-duty warden at the front desk tells you which reports fit you as you look now, and lets you own up and pay. It costs less than being caught, the wardens stop chasing you for it, and the town still remembers. The four wardens have new voiced desk lines.
- **Car damage you can see:** cracked glass on the side that was hit, a bumper that tears off and stays on the road, and a bent front wheel that leans, wobbles, slows the car and pulls it to one side. Bram mends it all.
- **Road news.** Driving into a lamp post or bench at speed is seen and talked of (a slow bump is not). The Bell's morning edition counts what happened on the roads since the day before, without names.
- **A new job from Bram:** return a mended car to a house uptown. Driving it is not theft; every new dent comes off the pay.
- **Fixed: a body getting up could float.** Halfway between lying in the street and crouching, nothing touched the ground for a few frames and the body hung up to 15 to 21 cm in the air. While getting up it is now held on the street, for you and for anyone knocked down.
- **Fixed: a patrol car's siren could stay on** while it waited at a junction, so the car giving way to it never moved.
- **Breakdowns.** Now and then a car of traffic breaks down at the kerb with smoke and hazard lights; traffic goes round it. Help the driver and it is a good deed people see, and they thank you in their own voice.
- **Uptown, after Port Townsend.** The town plan now follows a real Pacific Northwest port: downtown and the waterfront below, homes on the hill above (reasons and sources in `docs/TOWN.md`; nothing copied but the idea and the style). The terraces of the two top rows are now 40 detached wooden houses in pale colours, each with a front yard, a white picket fence with a gate, a garden path, a porch with turned posts, a drive, a garage and a mailbox with the house number, which is on the porch too. Back gardens are grass.
  - Fences and hedges stop you (you can vault a fence); gates and drives are open; porches and mailboxes are solid.
- **The town's trades.** A County Courthouse with a portico and a flag faces the Council House; Fire Station No. 1 has two tall red doors; a filling station has a lettered canopy and four pumps; Saltmarrow Motors has a showroom and six priced cars under bunting; a car park has marked bays and cars in some of them.
- **Buying a car.** Walk up to one on the dealer's lot: "Buy this hatchback (45)". Paid for, it is yours and nobody can call it stolen. Drive one off without paying and it is theft, like any other.
- **Benches.** Sit on any street bench; a step or a jump gets you up.
- **Boats.** Two fishing boats sail slow loops off the harbour.
- **Passers-by step aside** from someone running at them, and the first stranger you knock flat is taken as an accident; a second within 90 seconds, or one you keep at, is a misdeed. Before this, the automated detective lost all 16 test games by charging through crowds.
- **Traffic fixes found by the passers-by:** a driver who has decided to stop at an amber light no longer changes their mind at the line; a siren switches off just after a junction, never in the last metres before a stop sign; and of two cars turning into the same road from opposite sides, the one nearer the middle goes first instead of both.
- **Pulling a driver out of their car.** Walk up to a car of traffic that has stopped (at a light, in a queue) and choose "Pull the driver out". You open their door and haul them out; they land on the street, get up, and take it their own way: some shout after you, some back off, and some walk straight to the nearest warden and describe you. You then sit and drive off. It is theft, seen by whoever is about. Traffic later refills out of sight; at most four taken cars are left about the town.
- **Passers-by.** Twenty people with no part in the story walk the streets: to work, to lunch, to a bench, home at night. They wait for a gap before crossing, hurry and duck indoors in the rain, jump out of the way of a car coming too fast, stop for a word with each other, and stop and stare (or run) when something happens near them. A passer-by who saw you do something may tell the next person they meet, which the notebook shows as "a passer-by". Walk into one and they react like anyone else; knock one down and it is a misdeed. They use their own dice, and a test checks the story plays out exactly the same with or without them.
  - Ten new people from the same Rocketbox library (MIT licence), credited in `docs/ASSETS.md`. Up to 4 are drawn on the phone setting, 7 on Low, 11 on Medium, 19 on High.
  - Two new street voices, and new lines: drivers being robbed, passers-by being bumped, hit or startled, and "a driver told me" and "somebody in the street told me" for the story's people.
- **Fixed:** a car horn before any sound had started (before the first key press) stopped the game's frame with an error.
- **Six rooms you can walk into.** The SHOP, Odile's café, the Drowned Bell, the Saltmarrow Bell's office, Bram's garage and Dr. Osei's clinic now have insides: floor, walls, ceiling lamps, counters, shelves, tables, chairs and the rest, all solid. You walk in through the door; the doors swing open as anyone comes near. There is no loading screen.
  - Whoever works there stands behind the counter, and people whose day takes them there come in and sit at tables, on stools and benches. The Drowned Bell has a landlord of its own, with his own voice.
  - Shops keep opening hours. A shut door keeps you out, never in.
  - Indoors the camera stays inside the walls, the sea, wind and rain go faint, a murmur fills the café and the bar, and no rain falls.
  - Two people in the same room see each other; nobody sees through the walls. A hard tumble against a shop window never lands you inside, and no car gets in.
- **The SHOP sells more than coats, and cuts hair.** Coats, shirts, trousers, shoes, hats and whole outfits, tried on before you buy, with a wardrobe of what you own. Marlo also cuts hair in the chair at the back: six cuts, five colours. Clothes and hair show on your character and are kept in the save; older saves get a starting wardrobe.
  - A hat is now part of how witnesses describe you. Someone who remembers a bareheaded figure in a grey coat matches you less if you now wear a hat.
  - Marlo greets a first visit and a regular differently and remembers a customer kindly. The café, the Bell and the clinic serve food, drink and care that cost money and help.
- **Phone and tablet controls** (tested in emulation only). A thumbstick, a drag area for the camera, and buttons for sprint, jump, use, the map, the notebook and pause; at the wheel, gas, brake, handbrake, horn and a held "Get out" (a brush does not throw you out of a moving car). A rotate-your-phone sign, full screen where the browser allows it, and a phone picture setting that holds 30 frames a second. `test/mobile.mjs` drives it all with simulated touches.
- **Tests changed for the rooms**, not weakened: the checks that nobody ends up "inside a building" now mean inside a wall, because standing in one of the six rooms is allowed. Everything else in those tests is unchanged. New: `test/rooms.test.mjs` (13 tests).
- **Traffic lights, stop signs and smarter drivers.** Six junctions along Main Street and the market have traffic lights; the other crossroads have stop signs, some of them all-way stops. Both are drawn on the street, with stop lines and crossings on every side, and the lamps change with the game clock.
  - The town's drivers stop on red and at stop signs, take turns at all-way stops, keep out of a junction until it is clear, wait for people on the crossings, signal before turning, pull in to the kerb now and then, drive round a car left standing in the road, and pull over for an ambulance or a patrol car on a call.
  - Run a red light yourself and anyone who sees it may say so.
  - Traffic uses its own dice, never the story's, so it cannot change what the town does. A test checks this.
  - New tests (`test/traffic.test.mjs`) run ten minutes of traffic on two seeds and check: no car stands still for a minute, nobody crosses a stop line on red or rolls through a stop sign, cars do not drive into each other at junctions, sirens get through, and a car left in the road is driven round.
  - The old check that traffic stands still less than 10% of the time now allows up to 35%, because cars now stop for lights and signs (about a fifth of the time in practice). It also now fails if any car stands still for a minute on end.
  - The test bots now step round a wall and a bench they are wedged between, instead of pushing into them until the job runs out of time.
- **Fixed: bodies sinking into the street after a fall.** After jumping out of a moving car, or being knocked down by one, a body could sink into the pavement while getting up and stay too low afterwards. The game's own heights were always right; four faults in how the body was drawn caused it, for you and for everyone in town:
  - The limp body moves the hip bone so it can lie on the street, and the recorded movements never move it back. The hips now return to their place as the body gets up.
  - The blend from lying to standing used an easing curve past its end, where it turns back. About 0.6 s into getting up it flung the hips up to 4 m below the street. The curve now stops at its end.
  - Getting up threw away the list of movements without stopping them. A body that jumped out while still partly seated kept 22% of the sitting movement for good, and stood 5 cm low with bent knees. Leftover movements are now stopped.
  - Only some bones blended from the lying pose. The rest jumped to the standing-up movement and swung the legs through the street. Every bone now blends, and while a body lies or gets up, its feet, knees, hands, head and hips are kept above the street under each of them.
  - New tests check the game's heights for every way of getting out of a car, falls, knock-downs and a game saved mid-tumble. They also watch the drawn body frame by frame through real falls in the browser.
- **Solid street furniture.** You can no longer walk through lamps, trees, benches, bins, post boxes, hydrants, stalls, crates, railings, poles or bollards. All 599 of them are worked out from the town's own drawing code, and you slide along them instead of sticking.
- **Gardens.** Lantern Gardens are railed in, and everyone uses the four gates.
- **Cars.** Cars hit lamps and trees too, and you are pushed out of a car's body. A fast car can no longer pass through a thin post.
- **Jumping.** Space jumps. A run-up carries you further: 0 m standing, 2.5 m walking, 4.4 m running. There is no second jump in the air.
- **Vaulting and climbing.** Jump at something low, such as a bench, a planter, crates or a railing, and you vault it if there is room beyond. If there is not, you climb onto it. You can stand on low things and step up kerb-high ones.
- **Landings.** Falls land harder the higher they are: bent knees, a roll if you are going fast, a stumble, or a tumble with a limp body.
- **Health.** Falls and tumbles cost health, which comes back slowly. At nothing you black out and wake in Dr. Osei's clinic two hours later.
- **Jumping out of a moving car.** "Jump out" works at any speed. You take the car's speed with you and stumble, roll or tumble depending on how fast it was going. The empty car rolls on, slows as a car in gear does, and crashes into whatever is in its way. A blocked door sends you out of the other one, and if both are blocked you stay in.
- **People are solid.**
  - You, the townspeople and they themselves cannot pass through one another.
  - Walkers keep right to pass each other, step round lamps and benches, and squeeze past or give way in a crowd.
  - Walking into someone makes them step aside, stagger or be knocked back. Sprinting into them knocks them over. They react aloud in their own voice and temperament, a first accident is forgiven, and repeats are remembered. Knocking someone flat is a misdeed that witnesses pass on.
  - Knocked-down people and tumbling bodies go limp, then get up through a crouch.
- **Eleven new vehicles.** A police cruiser, a yellow cab, an ambulance, a sedan, a muscle car, a 1950s roadster, a pickup, a 4×4, a hatchback, a station wagon and a box truck now share the streets with the three older models. All are CC BY, each is its own model, and each has its own doors, wheels, steering wheel and interior. They are credited in the game and in `docs/ASSETS.md`.
- **Getting in and out.** You walk to the driver's door, reach for the handle, open it, sit and shut it before you can drive. Getting out, you open the door, step out and shut it before you can walk. If the driver's door is blocked you go in by the passenger's and climb across. Doors click open and thud shut.
- **Each car drives its own way.** Fourteen kinds, each with its own power, top speed, brakes, steering, grip and weight. The muscle car is quick and twitchy, the box truck heavy and slow, the hatchback nimble. Cars now keep some sideways speed through a turn. Rain cuts grip, and the handbrake slides the back out, with tyre squeal.
- **Damage.** Knocks dent the car where they land: front, back or either side, more the harder and lighter the car. A bump at walking pace does nothing. Hard hits break the headlamp on that side. Past half damage the engine smokes and the car loses power and top speed. At full damage it will not go. Bram at the garage mends any car for money.
- **Crashes.** They sound as hard as they were and jolt the camera. Cars bounce off walls and each other instead of sticking, and a car you hit is shoved.
- **The town notices.** Smashing hard into another car is a misdeed that witnesses see and pass on. If the car belongs to someone you know, they hold it against you and mention it.
- **Lamps.** Brake lamps light by day as well as night. Moving traffic flashes amber turn signals at the front and the red lamp at the back.
- **For testing.** F9, or `?solids` in the address, draws every collision outline.
- **Tests.** Seven collision tests cover all 599 props from eight sides, door reachability and car speed. Eight car tests cover handling per kind, braking and handbrake slides, where dents land, walls, wrecks, getting in by either door, the owner's grudge and repairs. Twelve body and crowd tests cover jumps, vaults, falls, car exits, the rolling car, blackouts, bumps and Lantern Night crowds.

## 2.1.0: everybody speaks (not released)

- Every line is spoken aloud in clear English by 27 different voices, with the feeling the line asks for. The wordless murmur is gone.
- You speak too, before they answer. It can be switched off.
- The opening, the jurors' votes and the ending are read aloud.
- Lips follow the sounds. Brows, eyelids and the corners of the mouth follow the mood; people look at you, blink, nod on the stressed words and listen when it is your turn.
- The street talks: greetings as you pass, shop calls, gossip with answers, wardens shouting, drivers you hold up, the boy with the morning paper.
- Voices come from where people stand, fade with distance and are muffled by walls. The music steps back for them.
- New sounds: steps that fit the ground, passing cars, doors, thunder, wind, waves, birds, workshops, a tune from the bar and the wardens' siren.
- Separate volumes for dialogue, music, effects and the town, and a switch for subtitles.
- The camera comes closer in conversation.
- Neighbours stop and talk to each other as you walk by: 38 short conversations, face to face, one after the other.
- Everybody has their own way of putting things and several greetings, which change each time you come back.
- People say something over a job: getting into your car, on the way, handing over a parcel, paying, opening a letter.
- People gesture with the feeling of the line: they shrug, nod, shake their head, laugh, fidget and wave.
- 80 cars stand at the kerbs, and you can take any of them. People will mind.
- Worn streets, hedges and woods on the hills, and a different name over every shop window.
- Voices load in two parts per person, so a first meeting fetches about a tenth of the sound.
- In a crowd you see a conversation or two, not a dozen captions at once.
- Passengers talk on the way, and you can ask what people are saying.
- Your headlamps light walls, trees and cars as well as the road, and nights are easier to see in.
- You kneel to search the wreck.
- "Pictures a second" in Options: as many as it can, or a steady 30. A laptop that slows down from heat is moved to 30 by itself.
- Fixed: people said good morning at night, and two people in a crowd gave the same answer.
- Fixed: passing cars stood still most of the time.
- Fixed: passing a parked car in your own lane counted as a crash.
- Fixed: a poster named a newspaper that does not exist.
- Fixed: jaws used to turn the wrong way.

## 2.0.0: the town made real (17 December 2026)

- People: 23 modelled bodies with faces, hands and their own clothes, who walk, run, talk, listen, sit at the wheel, read the paper, drink coffee and carry your parcels.
- Town: photographed brick, stone, slate and cobbles; modelled doors, windows with rooms behind them, balconies, chimneys and named shops; posters, street names, harbour clutter, real trees and hills.
- Cars: three modelled vehicles with glass, lamps, turning wheels and doors. You get in and out instead of vanishing.
- Light: baked shade and lamp light, wet streets that reflect, a sea that mirrors the boats, calmer evenings, readable nights, fog that swallows the sky.
- Camera: closer on foot, over the shoulder in conversation, leading a moving car, near or far with V, and slow shots behind the title.
- Four real picture settings, one suggested for your graphics chip. Changing it now takes effect at once and carries your game on; before, it waited for a reload.
- Fixed: a game saved at the wheel opened with the camera beside the car, so forward walked into it.
- Credits page with every author and licence.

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
