# The game on Unity

The whole game, made again on Unity for Android and for browsers, also on iPhones: eleven maps, three of them open with vehicles, hide and seek on a New Year square, thirteen classes with a character of their own, bots, matches online
through the game server, accounts, shop, inventory, cases, daily tasks, sounds and music. The browser game in `src/` does not depend on this folder.

## How it works

- `tools/bake.ts` runs the browser game's own code and writes down what never changes: the maps with their collision, routes and shadows of the sun, weapons,
  soldiers, outfits, items and the numbers of all rules. `tools/pack.py` prepares pictures, sounds, music and fonts, and `tools/icons.mjs` draws the icons. They write
  to `Assets/Resources/Baked/` and `Assets/StreamingAssets/`, which are not in the repository. Every map is a file of its own, which a browser loads when it is played.
- `tools/people.mjs` and `people.py` prepare the people of [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) for the skeleton of the game. The result is in `tools/people/`. Some figures are put together from several people and get a new suit there.
- `tools/commander.py` makes the Commander out of one of them: woodland uniform, black vest, rolled up sleeves, a cap.
- `tools/pieces.mjs` and `pieces.py` take windows, doors, cornices and furniture out of models from [Poly Haven](https://polyhaven.com), listed in `tools/house/list.mjs`. `tools/parts.ts` hands them to the maps, `homes.ts` puts them on houses, and `dens.ts` furnishes the rooms.
- `tools/outfits.ts` says what every class wears. `tools/fit.ts` lays plates, pouches and leaves on the body below, so that they follow its shape. `tools/sights.ts` has the sights and how far in front of the eye each weapon is held.
- `tools/outfits.ts` has what each class wears. Clothes, hat, face and outfit are one mesh, so that a soldier is drawn at once.
- `Match.cs`, `Fighter.cs` and `Brain.cs` follow `src/sim/` with the same rules and numbers. They draw nothing. `Trial.cs` plays whole matches with them.
- `tools/next.ts` has what only this version has so far: the flamethrower, the drone pilot, the tank, the helicopter and the artillery, ammo and armor packs, a jetpack that hovers, and what these classes cost. `Tricks.cs` plays it.
  `tools/fields.ts` lays out the open maps and `tools/cars.ts` models the vehicles, with small parts from `tools/trim.ts`. `Cars.cs` has their rules and how bots use them, `Garage.cs` draws them, `Cabin.cs` has the view from them. `Rides.cs` has the classes that are a vehicle, `Strike.cs` the map the artillery fires from, `Above.cs` the small camera over the place that it hits, `Guide.cs` the guide in the menu, `Manual.cs` the page about buttons and keys.
  Matches online have it too when the server runs the arena, see below. In rooms of the browser game people play by its own classes and skills.
- `tools/arms.ts` models the weapons that only this version has, and everything that flies out of a barrel. `tools/ninja.ts` bends the recorded movements for the Infiltrator.
- `tools/hands.ts` says how every weapon is held, and makes the movements of throwing a grenade. `FAMILY` and `HABITS` in `tools/next.ts` say what kind of weapon each one is and how that kind behaves:
  what crouching and sights give, how it fades with distance, how fast it is drawn, and how fast one walks with it.
- `tools/sounds.py` cuts the sounds that only this version has, one shot for each weapon among them, from the same free libraries as `tools/audio/effects.py`. Run it after `tools/pack.py`, which writes the list of sounds anew:
  `python3 unity/tools/sounds.py <folder with the libraries>`.
- `Updater.cs` and `Assets/Plugins/Android/Updater.java` renew the Android app. `tools/release.py` cuts an APK into pieces for the game server and writes `public/app.json`, which names the newest version. Raise `bundleVersionCode` and sign with the same key every time.
- `Net.cs` and `Link.cs` talk to the game server of the browser game, so that people on both versions can play together. `Front.cs` plays the matches that have everything, see below. `Bag.cs` asks it for accounts and purchases.
- `Home.cs`, `Vault.cs`, `Menu.cs`, `Deploy.cs` and `Hud.cs` draw all menus with `Ui.cs`. The texts are those of the browser game, in Ukrainian and English.
- `Hud.cs` follows the look of the browser game. `Layout.cs` keeps the places of the buttons for thumbs, which the player can move in the settings.
- No lamps and no shadow maps: light and shade are in the baked maps, soldiers are moved by the graphics chip, and only what can be seen from a place is drawn.
  The sharpness adapts to the device.
- Phones and computers read different packed pictures, so the browser version has two sets of data. The page takes the one that fits.
- There is almost nothing in the scene. `Assets/Editor/Build.cs` writes the settings that would otherwise be clicked together in windows.

## Matches online

- `server/` is a program without the engine that runs matches by the very same files: `Match.cs`, `Cars.cs`, `Brain.cs` and the others. `Engine.cs` has the few pieces of the engine that they use, `Host.cs` takes
  what players send and writes down what they get, and `Arena.cs` talks to the game server through its input and output.
- The game server starts it when it finds `arena/arena`, or whatever `ARENA` names, see `src/server/arena.ts`. Without it every room is one of the browser game.
- A copy of the game says which version of the messages it knows. When it is not that of the arena, it gets a room of the browser game, and it cannot join the others. Raise `Version` in both `Host.cs` and `Front.cs`
  whenever the messages or the rules change.
- Everything that the player moves is worked out at once by the same rules, and corrected when the server says otherwise. Others are shown a moment late.
- `server/build.sh <folder>` builds it with the .NET 8 SDK, clang and lld into one file that needs nothing from the system, and `tools/arena.py` adds the maps and rules, without anything that is only drawn.
- For trying things out, `ARENA_POINTS` gives everybody points at the start and `ARENA_TIME` shortens matches to so many seconds.

## Building

Unity 6000.3.31f1 with its Android and Web modules and an activated licence, Node, Python with Pillow and NumPy, and ffmpeg are needed. `build.sh` does all the steps.
To open the project in the editor, run the three tools and `Gunfire.Build.Prepare` first.

In a room for friends the host chooses how many bots play and how good they are. `src/server/arena.ts` shares them out between the sides and leaves the other places empty.

`Gunfire.Build.Check` compares the rules with those of the browser game and plays a match between bots on every map.

The browser version looks for the game server at the address it comes from. Without one there are only matches against bots.

Words after the question mark of the browser version's address, or on the command line: `map=harbour` starts a match there, `at=20` at that second of it, `class=3`, `skill=1` and
`side=1` choose who to be, `car=0` to `car=3` with `seat=1` starts in a vehicle, `car=foe` and `car=wreck` show an enemy tank and a wreck, `rich` gives enough points for every class, `demo` lets a bot play for you, `touch` shows the buttons, `server=` names another game server, and `join=` goes into a room by its code.

## Houses

`tools/dens.ts` builds the houses of Dust Plain and White Airfield out of pieces: walls, floors, steps, glass and furniture. `Valley.Shatter` finds the pieces that a blast
takes away, and `Match.Crack` those that a bullet does. Bots walk around houses, not into them. To start in a place, add `spot=x,z,yaw` to the address.

`tools/homes.ts` dresses all other houses in the manner of their map: mud bricks, tiled roofs, snow or metal.

## Hills and craters

`hills` in `tools/fields.ts` makes the land of the open maps: heights on a grid of 4 metres, level below houses. Everything else is measured from the ground, and `Valley.Lift` says how high
the ground lies at a place, craters included. `Match.Dig` leaves a crater after large explosions, `Town.Dig` draws it. Add `dig=x,z,r` to the address to start with one.

## Commander

`Command.cs` has the rules: one in a team at a time, help for everybody close by, and the planes. `Tablet.cs` is the map to call them from.

## Bomb and boss

The boss is a walking machine that only explosives hurt: `Walker.cs` moves its legs and `unity/tools/mech.ts` builds it. `Charges.cs` has the sticky bombs. Add `mode=3&boss=look` to stand in front of the boss at once.

`Siege.cs` has the rules of the bomb mode and `Raid.cs` those of the waves and the boss, each with how bots play it. `Modes.cs` shows both. To try them at once, add `mode=2` or `mode=3`
with a `map`.

## Hide and seek

`Assets/Scripts/Hunt.cs` holds the rules and the bots, `Guise.cs` what the player sees. One seeker has their eyes closed for 25 seconds and then 210 seconds to find up to eight
others, who look like things of the map (`DECOYS` in `tools/yule.ts`). Only the map `yule` has such things. In rooms `src/server/arena.ts` gives the seeker's role to another
person every round and starts the next round by itself. `tools/yule.py` writes the music and the bells of that map. To try it at once, add `hunt&map=yule` and `side=0` (seek) or
`side=1` (hide) to the address.
