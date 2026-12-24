# The game on Godot

A native version of the game for Android, browsers and later the iPhone. It has all seven maps, nine classes with their weapons and skills, four kinds of
grenades, supply crates, crates that break, sentry guns, first person and third person, both languages, and bots eight against eight. The frame rate can be shown
on the screen, and the pause and the end of a match say how smooth it was.

Friends play together through the same server as the browser game: one opens a room, the others enter its code (`scripts/net.gd`, `scripts/link.gd`).

Accounts are the same as in the browser game, with level, coins, inventory, shop, crates, missions and class mastery. The server decides everything about them
(`scripts/bag.gd`, `scripts/vault.gd`). Without a server the menu leaves them out.

It looks and sounds like the browser game: the same logo, colours, pages, music and sounds. Weapons, clothes and crates can be turned and looked at from close up
(`scripts/preview.gd`), and each class has a figure of its own (`tools/kinds.ts`).

Not in it yet: profiles of other players. The browser game does not depend on this folder.

## How it works

- `tools/bake.ts` runs the browser game's own code and writes down what never changes: collision, routes, houses, shadows of the sun, which squares of the map can
  be seen from where, and the movements of the soldiers. `tools/pack.py` prepares pictures, sounds and fonts. Both write to `baked/`, which is not in the repository.
- `scripts/match.gd`, `fighter.gd` and `brain.gd` follow `src/sim/` with the same rules and numbers. They draw nothing and can run without a screen.
- `scripts/app.gd` loads what everything shares, then goes back and forth between `home.gd` (menu) and `game.gd` (a match).
- In browsers the maps are not part of the game file. Each is loaded when somebody wants to play on it.
- In browsers the page plays all short sounds itself (`web/shell.html`), because the engine builds a dozen audio parts for every shot. `tools/split.mjs` puts them into one file.
- `tools/cards.gd` takes the pictures of the maps and the yard behind the menu. The menu is drawn by `scripts/ui.gd` and the pages in `home.gd` and `vault.gd`.
- The sun never moves, so there are no lamps and no shadow maps. A picture says how high the shadow reaches at every place.
- Joints of the soldiers lie in a picture too. The graphics chip moves the figures by itself.
- GDScript and the Compatibility renderer (OpenGL ES 3) keep all platforms open: Android, iPhone, computers and browsers.

## Building

Godot 4.7.2 with its export templates, Node, Python with Pillow and NumPy, ffmpeg, Java and the Android build tools are needed. `build.sh` does all the steps.

```
godot --path godot                                                  # play on a computer
godot --headless --path godot -s res://tests/match.gd               # bots play two matches
godot --path godot -s res://tests/pages.gd -- /tmp/menu front shop gun        # pictures of the menu, with a made up account
godot --path godot -s res://tests/look.gd -- --touch --screens /tmp/match      # class screen, pause, end of a match, new level
godot --headless --path godot --fixed-fps 30 -s res://tests/touch.gd # buttons, pause, end of a match
godot --headless --path godot -s res://tests/online.gd -- --server=http://localhost:8099 # two players on a server started with PORT=8099 npm run dev:server
godot --headless --path godot -s res://tests/bag.gd -- --server=http://localhost:8099    # an account, a case, the shop
godot --path godot -s res://tests/crowd.gd -- --demo                # what a frame costs while everybody fights in one place
godot --path godot -s res://tests/look.gd -- --demo --touch /tmp/out 10 40  # pictures at these seconds
```
