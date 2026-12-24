# The game on Godot: a trial

A native version of one map, to find out how smoothly the game runs on a weak tablet before anything else moves over. It has Iron Valley, the Assault class
with the Spearhead and the Viper, one kind of grenade, five capture points, and bots eight against eight. The frame rate is always on the screen, and the pause
and the end of a match show the average, the worst moments and the share of time with at least 40 frames a second.

Not in it: the other maps and classes, first person, crates that break, supply crates, shops, accounts and playing online. The browser game does not depend on this folder.

## How it works

- `tools/bake.ts` runs the browser game's own code and writes down what never changes: collision, routes, houses, shadows of the sun, which squares of the map can
  be seen from where, and the movements of the soldiers. `tools/pack.py` prepares pictures, sounds and fonts. Both write to `baked/`, which is not in the repository.
- `scripts/match.gd`, `fighter.gd` and `brain.gd` follow `src/sim/` with the same rules and numbers. They draw nothing and can run without a screen.
- The sun never moves, so there are no lamps and no shadow maps. A picture says how high the shadow reaches at every place.
- Joints of the soldiers lie in a picture too. The graphics chip moves the figures by itself.
- GDScript and the Compatibility renderer (OpenGL ES 3) keep all platforms open: Android, iPhone, computers and browsers.

## Building

Godot 4.7.2 with its export templates, Node, Python with Pillow and NumPy, ffmpeg, Java and the Android build tools are needed. `build.sh` does all the steps.

```
godot --path godot                                                  # play on a computer
godot --headless --path godot -s res://tests/match.gd               # bots play two matches
godot --headless --path godot --fixed-fps 30 -s res://tests/touch.gd # buttons, pause, end of a match
godot --path godot -s res://tests/look.gd -- --demo --touch /tmp/out 10 40  # pictures at these seconds
```
