# The game on Unity

The whole game, made again on Unity for Android and for browsers, also on iPhones: ten maps, three of them open with vehicles, thirteen classes with a character of their own, bots, matches online
through the game server, accounts, shop, inventory, cases, daily tasks, sounds and music. The browser game in `src/` does not depend on this folder.

## How it works

- `tools/bake.ts` runs the browser game's own code and writes down what never changes: the maps with their collision, routes and shadows of the sun, weapons,
  soldiers, outfits, items and the numbers of all rules. `tools/pack.py` prepares pictures, sounds, music and fonts, and `tools/icons.mjs` draws the icons. They write
  to `Assets/Resources/Baked/` and `Assets/StreamingAssets/`, which are not in the repository. Every map is a file of its own, which a browser loads when it is played.
- `tools/people.mjs` and `people.py` prepare the people of [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) for the skeleton of the game. The result is in `tools/people/`. Some figures are put together from several people and get a new suit there.
- `tools/outfits.ts` says what every class wears. `tools/fit.ts` lays plates, pouches and leaves on the body below, so that they follow its shape. `tools/sights.ts` has the sights and how far in front of the eye each weapon is held.
- `tools/outfits.ts` has what each class wears. Clothes, hat, face and outfit are one mesh, so that a soldier is drawn at once.
- `Match.cs`, `Fighter.cs` and `Brain.cs` follow `src/sim/` with the same rules and numbers. They draw nothing. `Trial.cs` plays whole matches with them.
- `tools/next.ts` has what only this version has so far: the flamethrower, the drone pilot, the tank, the helicopter and the artillery, ammo and armor packs, a jetpack that hovers, and what these classes cost. `Tricks.cs` plays it.
  `tools/fields.ts` lays out the open maps and `tools/cars.ts` models the vehicles. `Cars.cs` has their rules and how bots use them, `Garage.cs` draws them, `Cabin.cs` has the view from them. `Rides.cs` has the classes that are a vehicle, `Strike.cs` the map the artillery fires from, `Guide.cs` the guide in the menu.
  The game server does not know any of it yet, so matches online go by its own classes and skills.
- `Net.cs` and `Link.cs` talk to the game server of the browser game, so that people on both versions can play together. `Bag.cs` asks it for accounts and purchases.
- `Home.cs`, `Vault.cs`, `Menu.cs`, `Deploy.cs` and `Hud.cs` draw all menus with `Ui.cs`. The texts are those of the browser game, in Ukrainian and English.
- `Hud.cs` follows the look of the browser game. `Layout.cs` keeps the places of the buttons for thumbs, which the player can move in the settings.
- No lamps and no shadow maps: light and shade are in the baked maps, soldiers are moved by the graphics chip, and only what can be seen from a place is drawn.
  The sharpness adapts to the device.
- Phones and computers read different packed pictures, so the browser version has two sets of data. The page takes the one that fits.
- There is almost nothing in the scene. `Assets/Editor/Build.cs` writes the settings that would otherwise be clicked together in windows.

## Building

Unity 6000.3.31f1 with its Android and Web modules and an activated licence, Node, Python with Pillow and NumPy, and ffmpeg are needed. `build.sh` does all the steps.
To open the project in the editor, run the three tools and `Gunfire.Build.Prepare` first.

`Gunfire.Build.Check` compares the rules with those of the browser game and plays a match between bots on every map.

The browser version looks for the game server at the address it comes from. Without one there are only matches against bots.

Words after the question mark of the browser version's address, or on the command line: `map=harbour` starts a match there, `at=20` at that second of it, `class=3`, `skill=1` and
`side=1` choose who to be, `car=0` to `car=3` with `seat=1` starts in a vehicle, `car=foe` and `car=wreck` show an enemy tank and a wreck, `rich` gives enough points for every class, `demo` lets a bot play for you, `touch` shows the buttons, and `server=` names another game server.
