# Asset list

Every file that comes with the game, where it is from, its licence and what was changed. Nothing comes from GTA or any other game: no file, map, name, likeness or music. Saltmarrow, its people and its story are original.

Files named `*_n.webp` and `*_d.webp` hold the relief and shine of the model with the same name, and `people.json`, `cars.json` and `bikes.json` are lists made by our own tools.

## Made for this game (MIT, this repository)

| What | Made by |
|---|---|
| The town, boats, street furniture, trees, hills, sky, water and weather | `src/render`, wearing the photographs below |
| Shop names, posters and street names | Written for the game, painted by `src/render/lettering.js` |
| `light.png` and `light.webp`, the baked light of the town | `tools/bake.mjs` |
| `half/`, half-size copies of the pictures in `surface`, `people` and `cars`, same sources and licences | `tools/small.py` |
| `surface/water.webp`, the ripples | `tools/textures.mjs` |
| `faces/*.webp`, the portraits | Photographed inside the game by `tools/portraits.mjs`, so they show the Rocketbox people below |
| Sound effects, street sounds and music | Synthesised by `src/audio/audio.js` and `src/audio/town.js` |
| Voices, `voices/*.vox` | Our own lines, spoken by [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) v1.0 (Apache-2.0) with its published voices, mixed and shaped by `tools/voices`. No real person is imitated. See [audio/VOICES.md](audio/VOICES.md) |
| Story, names and dialogue | Written for the game with Claude |
| Icon, map | `public/icon.svg`, `src/ui` |

## People: Microsoft Rocketbox Avatar Library

[microsoft/Microsoft-Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT licence, Copyright (c) 2020 Microsoft. The licence text is in `public/credits.txt`, which ships with the game.

Changed by `tools/people.mjs`: joined into one mesh with three levels of detail, textures packed into one picture, some clothes dyed, badges and lettering painted over, glasses, pistols and belts of equipment removed.

| File | Who | Original |
|---|---|---|
| `people/you.*` | The player | Adults/Male_Adult_07 |
| `people/odile.*` | odile | Adults/Female_Adult_11 |
| `people/bram.*` | bram | Adults/Male_Adult_12 |
| `people/wick.*` | wick | Adults/Male_Adult_03 |
| `people/mercy.*` | mercy | Professions/Business_Female_01 |
| `people/osei.*` | osei | Professions/Business_Male_05 |
| `people/vane.*` | vane | Professions/Business_Female_02 |
| `people/pell.*` | pell | Professions/Gardener_Male_01 |
| `people/crane.*` | crane | Professions/Pilot_Male_02 |
| `people/dov.*` | dov | Professions/Business_Male_04 |
| `people/sable.*` | sable | Professions/Business_Female_04 |
| `people/juno.*` | juno | Adults/Female_Adult_07 |
| `people/nell.*` | nell | Adults/Female_Adult_13 |
| `people/tansy.*` | tansy | Professions/Chef_Female_01 |
| `people/rook.*` | rook | Professions/Wood_Male_01 |
| `people/lark.*` | lark | Adults/Male_Adult_04 |
| `people/hesper.*` | hesper | Professions/Business_Female_03 |
| `people/ivo.*` | ivo | Professions/Delivery_Male_01 |
| `people/marlo.*` | marlo | Adults/Male_Adult_13 |
| `people/w1.*` | w1 | Professions/Security_Female_01 |
| `people/w2.*` | w2 | Professions/Police_Male_01 |
| `people/w3.*` | w3 | Professions/Pilot_Female_02 |
| `people/w4.*` | w4 | Professions/Security_Male_01 |
| `people/x1.*` | A passer-by | Adults/Male_Adult_01 |
| `people/x2.*` | A passer-by | Adults/Male_Adult_02 |
| `people/x3.*` | A passer-by | Adults/Male_Adult_05 |
| `people/x4.*` | A passer-by | Adults/Male_Adult_08 |
| `people/x5.*` | A passer-by | Adults/Male_Adult_15 |
| `people/x6.*` | A passer-by | Adults/Female_Adult_01 |
| `people/x7.*` | A passer-by | Adults/Female_Adult_03 |
| `people/x8.*` | A passer-by | Adults/Female_Adult_05 |
| `people/x9.*` | A passer-by | Adults/Female_Adult_09 |
| `people/x10.*` | A passer-by | Adults/Female_Adult_12 |
| `people/moves.glb` | Everyone | Animations of the same library. Since December 2026 also its slow walk, slow run, fast run, bruised walk and injured run (`walk_slow_01`, `run_slow_01`, `run_fast_01`, `walk_bruised`, `run_injured`), fetched by `tools/fetch-people.mjs` |

## Cars: Sketchfab, Creative Commons Attribution 4.0

| File | Original | Author |
|---|---|---|
| `cars/saloon.*` | [Game-ready asset "GAZ 21 Volga"](https://sketchfab.com/3d-models/12c336887d8d4abd908a464fc656cdfd) | Daniel_Bakunin |
| `cars/limousine.*` | [Low Poly Car - Cadillac 75 Sedan 1953](https://sketchfab.com/3d-models/2935f8faa5f64ce4a3bd65af0f925c21) | ROH3D (the name embedded in the file is tedpermana) |
| `cars/van.*` | [French delivery van - Low poly model](https://sketchfab.com/3d-models/a350a422d200485ea57778dc42139edc) | Daniel Zhabotinsky |
| `cars/cruiser.*` | [Fairheaven LT '80 Cop Cruiser](https://sketchfab.com/3d-models/61766c1e6e1e4b2b803c174f33433a74) | DanielZhabotinsky |
| `cars/cab.*` | [Canyon '75 Taxi](https://sketchfab.com/3d-models/9e8f92a215784f3d8aaaaeab1bef54c4) | DanielZhabotinsky |
| `cars/ambulance.*` | [Shvan '92 Ambulance](https://sketchfab.com/3d-models/2856dd3c61f940909dced9a5c0379484) | DanielZhabotinsky |
| `cars/sedan.*` | [Riverside '88](https://sketchfab.com/3d-models/8509a7f82665442592627940b7a1cfab) | DanielZhabotinsky |
| `cars/muscle.*` | [Phoenix 455 '71](https://sketchfab.com/3d-models/955edc733c6d44fabc0ad7c246a15896) | DanielZhabotinsky |
| `cars/roadster.*` | [Duntov '57](https://sketchfab.com/3d-models/a6840c4f4b4b45ca805d0f76e809f042) | DanielZhabotinsky |
| `cars/pickup.*` | [Conquer '89 Pickup](https://sketchfab.com/3d-models/6c48c94be8974dc7a5932f697c0ba68f) | DanielZhabotinsky |
| `cars/scout.*` | [Bokaroo '67](https://sketchfab.com/3d-models/22015d1863d6455aa31cfd738b972c50) | DanielZhabotinsky |
| `cars/hatch.*` | [Ace '11](https://sketchfab.com/3d-models/055ff8a21b8d4d279debca089e2fafcd) | DanielZhabotinsky |
| `cars/wagon.*` | [Fairheaven SW '84](https://sketchfab.com/3d-models/aa0becb6e854422596cac6b21bf79787) | DanielZhabotinsky |
| `cars/boxtruck.*` | [LCT 3000 '95](https://sketchfab.com/3d-models/663a0953c038434a918cb85725c88ffa) | DanielZhabotinsky |

## Motorcycles, the moped and bicycles: Sketchfab, Creative Commons Attribution 4.0

Turned to face forward, scaled to real size, the wheels cut out to turn on their own, simplified and the pictures made smaller by
`tools/bikes.mjs`. In the game none carries a maker's name: three of the original titles name real makers, and the game calls them
a motorcycle, a sports motorcycle, a cruiser motorcycle and a moped.

| File | Original | Author |
|---|---|---|
| `bikes/far.glb` | The six below, simplified for a distance by `tools/bikes-far.mjs`: same authors, same licence | See below |
| `bikes/roadbike.glb` | [Motorcycle](https://sketchfab.com/3d-models/fab401e6e0a14c88a3f3bc994627e313) | Jenna-W |
| `bikes/scooter.glb` | [Piaggio SI Scooter](https://sketchfab.com/3d-models/fe75689a108744b7acf5003d677d4c8e) | Tomasoo |
| `bikes/mountain.glb` | [Mountain Bike](https://sketchfab.com/3d-models/605ad79beee1414da64f7f012a394610), coloured by `tools/bikes-paint.mjs` | sflyds |
| `bikes/chopper.glb` | [1990 Fatboy inspired Cruiser Motorcycle](https://sketchfab.com/3d-models/a38557914e324e418a407071eaedf6ec) | alpha_0816 |
| `bikes/bicycle.glb` | [bicycle](https://sketchfab.com/3d-models/e559f6bccecf44a2b73e1da8ffce6b66) | CvO |
| `bikes/sport.glb` | [Honda CB 750 F Super Sport 1970](https://sketchfab.com/3d-models/f121301624174b179ca4d50158797b03) | Alex.Ka. |

[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changed by `tools/cars.mjs`: simplified, recoloured, number plates and emblems painted over, front doors cut out so they open. The authors do not endorse this game. The eleven added in 2.2.0 were changed by `tools/fleet.mjs`: simplified, packed into one picture each, maker's badges, number plates, engines and suspension left out. Names are as the models were downloaded from the Objaverse copy; some have since been renamed on Sketchfab.

## Surfaces: Poly Haven, CC0 1.0

Levelled, partly desaturated and packed by `tools/textures.mjs`.

| File | Original |
|---|---|
| `surface/brick_*.webp` | [brick_wall_006](https://polyhaven.com/a/brick_wall_006) |
| `surface/brickOld_*.webp` | [brick_wall_001](https://polyhaven.com/a/brick_wall_001) |
| `surface/plaster_*.webp` | [white_plaster_02](https://polyhaven.com/a/white_plaster_02) |
| `surface/stone_*.webp` | [concrete_block_wall](https://polyhaven.com/a/concrete_block_wall) |
| `surface/concrete_*.webp` | [brushed_concrete](https://polyhaven.com/a/brushed_concrete) |
| `surface/asphalt_*.webp` | [asphalt_02](https://polyhaven.com/a/asphalt_02) |
| `surface/cobble_*.webp` | [cobblestone_pavement](https://polyhaven.com/a/cobblestone_pavement) |
| `surface/paving_*.webp` | [concrete_pavers_02](https://polyhaven.com/a/concrete_pavers_02) |
| `surface/slate_*.webp` | [roof_slates_03](https://polyhaven.com/a/roof_slates_03) |
| `surface/tile_*.webp` | [clay_roof_tiles_03](https://polyhaven.com/a/clay_roof_tiles_03) |
| `surface/planks_*.webp` | [white_planks_clean](https://polyhaven.com/a/white_planks_clean) |
| `surface/metal_*.webp` | [worn_corrugated_iron](https://polyhaven.com/a/worn_corrugated_iron) |
| `surface/grass_*.webp` | [leafy_grass](https://polyhaven.com/a/leafy_grass) |
| `surface/bark_*.webp` | [bark_brown_02](https://polyhaven.com/a/bark_brown_02) |
| `surface/paint_*.webp` | [painted_plaster_wall](https://polyhaven.com/a/painted_plaster_wall) |
| `surface/iron_*.webp` | [concrete_floor_worn_001](https://polyhaven.com/a/concrete_floor_worn_001) |
| `leaves.webp` | Leaves of [tree_small_02](https://polyhaven.com/a/tree_small_02), arranged into twigs |

## Fonts and code

| What | Licence |
|---|---|
| Bricolage Grotesque, Atkinson Hyperlegible (Fontsource packages) | SIL Open Font License 1.1 |
| three.js, with its meshopt decoder | MIT |

## Looked at and not used

Mixamo animations (may not be passed on as files), models with non-commercial or no-derivatives licences, and anything taken from a commercial game.
