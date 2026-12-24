# The game on Unity: a trial

The same small part of the game as the first trial on Godot, made again on Unity to compare the two engines: Iron Valley, the Assault class with the
Spearhead and the Viper, one kind of grenade, five capture points, and bots eight against eight. The frame rate is always on the screen, and the pause and the
end of a match show the average, the worst moments and the share of time with at least 40 frames a second.

Not in it: the other maps and classes, first person, crates that break, supply crates, shops, accounts and playing online. The browser game does not depend on this folder.

## How it works

- `tools/bake.ts` runs the browser game's own code and writes down what never changes: collision, routes, houses, shadows of the sun, which squares of the map can
  be seen from where, and the movements of the soldiers. `tools/pack.py` prepares pictures, sounds and fonts. Both write to `Assets/Resources/Baked/`, which is not
  in the repository.
- `Match.cs`, `Fighter.cs` and `Brain.cs` follow `src/sim/` with the same rules and numbers. They draw nothing and can run without a screen.
- The world, the light and the sharpness that adapts to the device work as in the Godot trial: no lamps, no shadow maps, and soldiers moved by the graphics chip.
- Android uses OpenGL ES 3, also as in the Godot trial, so that only the engines differ.
- Phones and computers read different packed pictures, so the browser version has two files with data. The page takes the one that fits.
- There is almost nothing in the scene. `Assets/Editor/Build.cs` writes the settings that would otherwise be clicked together in windows.

## Building

Unity 6000.3.31f1 with its Android and Web modules and an activated licence, Node, Python with Pillow and NumPy, and ffmpeg are needed. `build.sh` does all the steps.
To open the project in the editor, run the two tools and `Gunfire.Build.Prepare` first.

Words after the question mark of the browser version's address, or on the command line: `demo` lets a bot play for you, `touch` shows the buttons, and `at=20` starts
at that second of the match.
