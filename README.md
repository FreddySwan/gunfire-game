# Gunfire

An 8v8 team shooter for phone browsers. Raiders and Wardens fight over capture points on large maps, and whoever is knocked out is back in the fight seconds later. Nine classes: five are free, four cost points earned in the match. Play with friends through a room link, or solo against bots.

The logo, the layout of the maps, most weapons and the music are original. Surfaces, skies and many props are photo scans from Poly Haven, and the soldiers wear simulated clothes over exported characters. Sounds are cut from free recordings of real weapons, impacts and instruments. Everything ships with the game; [CREDITS.md](CREDITS.md) lists sources and licences.

## Run it

```
npm install
npm run dev        # client on :5173, game server on :8080
```

To run the production build locally: `npm run build && npm start`, then open http://localhost:8080.

| Command | What it does |
| --- | --- |
| `npm test` | Rules, map, full bot matches and rooms |
| `npm run typecheck` | TypeScript only |
| `npm run build` | Client and server into `dist/` |
| `npm run build:solo` | One HTML file with bots only, into `dist-solo/` |

## Deploy on Railway

1. New Project, Deploy from GitHub repo, and choose this repository.
2. Railway detects Node and uses `npm run build` and `npm start`. No variables are required, since `PORT` is set by Railway.
3. In the service's settings, open Networking and generate a domain. Invite links use whichever domain the page is opened on.
4. Optional: set the healthcheck path to `/health`.

Keep the service at **one replica**. Rooms live in memory, so a second replica would split players, and a redeploy ends running games.

5. For accounts, right-click the project canvas, create a volume, connect it to this service and set the mount path to `/data`. Railway passes the path to the server. Without a volume, accounts stay off and everyone plays as a guest, because a redeploy would erase them.

Optional variables: `MAX_ROOMS` (default 80) and `DATA_DIR` (where accounts are kept, `data/` when run locally).

## This branch: the game on Unity

The branch `unity-web` is what a second Railway service deploys. It is the same server, but its address opens the Unity version from `public/unity/`,
which is built from `unity/`. The browser game stays at `/classic`, and its invite links work too. To bring it up to date, merge the branch with the Unity version,
build it for browsers and copy `unity/build/web/` to `public/unity/`.

## Android app

`android/` wraps the game in a full-screen Android app for Android 8 and later. The package needs no Gradle or Android Studio:

```
sudo apt install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 default-jdk
npm install
android/build.sh        # writes android/build/gunfire.apk
```

- The game updates itself. When the server answers within 4 seconds, the app shows the server's version and saves it on the phone for playing without internet. Until the first update it uses the copy inside the APK. An app that comes back to the main menu after 10 minutes in the background looks for a new version again.
- A new APK is only needed when something under `android/` changes.
- The page runs under the server's address, so rooms, accounts and invite links work as on the site. The address is `server_host` in `android/res/values/values.xml`.
- Set `ANDROID_KEYSTORE` and `ANDROID_KEYSTORE_PASS` to sign a release. Android installs an update only when it has the same key as the installed app, so keep the key safe and out of this repository. Without them the script signs with a throwaway key.
- The phone's back button presses the visible screen's own back button. The list of those buttons is `BACK` in `MainActivity.java`.

- If Android ends the page because memory ran out, the app starts it again instead of closing.

## Phones and memory

Browsers on phones throw a page away when it takes too much memory, and an iPhone does so without a word. What keeps the game small:

- Pictures of surfaces go to the graphics card one by one (`Surfaces` in `src/client/kit.ts`), and the shapes of a map are forgotten once they are there (`sent()` in `src/client/soup.ts`).
- Phones get smaller pictures, and sounds with one channel.
- When the frame rate drops, effects are left out without building new shaders (`simplify()` in `src/client/post.ts`), because that would freeze a phone in the middle of a match.
- Sounds go through a fixed set of ways to the speakers that are used again and again, and a sound that nobody would hear is not made at all (`take()` in `src/client/audio.ts`). Safari frees what a finished sound leaves behind much too late: a match used to grow by 30 MB a minute, and by 100 MB when a call or another app had interrupted the sound.
- If a match breaks off anyway, the next start uses simple graphics and says so, with the map, the time, the look and whether the page or only the graphics card gave up (`src/client/rescue.ts`).

Weak devices, such as tablets with 4 GB, start with simple graphics (`weak()` in `src/client/input.ts`). These draw rough copies of models further away (`src/client/crude.ts`), less noise on the ground, and a picture that quickly gets less sharp until it is smooth (`pace()` in `src/client/view.ts`).

Phones and tablets draw only the houses and things that can be seen over and between other houses (`src/client/sight.ts`). The corner of the screen can show `CPU 18/45`: the usual and the longest time in milliseconds that the processor needed for a frame. Few frames with short times mean that the graphics card is the limit.

Slow processors are the other limit. The buildings of a map go to the graphics card with one command (`Grid.mesh()` in `src/client/soup.ts`). With simple graphics, bots play in a thread of their own (`src/client/arena.ts`), and a device that cannot prepare 60 frames a second shows an even 30. Phones move the joints of fighters less often when nobody can see them. The corner of the screen shows frames per second, and the delay to the server in online games.

An app on the home screen or a tab can stay open for days. The game asks the server for a newer version when it comes back into view, and reloads only in the menu (`src/client/fresh.ts`). The settings show the name of the version.

## Accounts

An account is a name, a password, an outfit and an inventory in one SQLite file (`src/server/accounts.ts`). Passwords are stored as salted scrypt hashes. A device stays logged in through a cookie that scripts cannot read, for 400 days after its last visit. Guests can play too, but not under a name that has an account. There is no password recovery.

## Profiles, levels and bots

A profile has a badge, a level, a title, a match record and medals. Tap your card in the menu to open it, or any name on the scoreboard to see somebody else's. New badges open with levels. The record is kept from the first match after this was added, so older accounts start it at zero.

Bots have the same kind of profile, always the same one for the same nickname (`src/sim/people.ts`). Their card says that they are bots.

## Classes

All classes are listed in `CLASSES` in `src/sim/config.ts`. The five free ones have an advantage, a skill, main weapons to choose from, a second weapon and grenades. Pick a class in the menu, in a room, or on the screen between two lives. A change during a life counts from the next one. The choice is remembered on the device.

| Class | Skill | Second weapon |
| --- | --- | --- |
| Assault | Breakthrough: a quick dash | Viper |
| Medic | Field hospital: a zone that heals the squad | Sedative |
| Engineer | Sentry gun: fires at enemies by itself and can be destroyed | Stubby |
| Sniper | Recon pulse: reveals enemies nearby | Marshal |
| Heavy | Steel wall: a shield that takes most of the damage | Flare Gun |

Better classes cost match points for every life (`price`). Basic classes can do a bit of everything. These do one thing far better, carry no grenades and no second weapon, and pay with a weakness (`flaw`):

| Class | Points | Strength | Weakness |
| --- | --- | --- | --- |
| Infiltrator | 400 | Fastest, dashes every 2.5 seconds, a blade that needs two cuts or one from behind | No gun, no armor |
| Hunter | 500 | Invisible from afar, one hit takes out almost anybody | 60 health, one round at a time, a shot shows them to everybody |
| Rocketeer | 700 | Flies above the cover and fires rockets | 75 health, no cover in the air, the tank only fills on the ground |
| Juggernaut | 900 | 200 armor in front that takes 90% of a hit, endless machine gun | Slow, cannot jump, no armor on the back |

A skill is on F, or its button on a phone. Cooldowns and durations are `SKILLS` in `src/sim/config.ts`, the rules are in `src/sim/world.ts`, and what they look like is in `src/client/skills.ts`.

## Sound and music

Effects are one file, `effects.mp3`, with a table of where each sound starts. Most sounds have several takes, and `src/client/audio.ts` never plays the same take twice in a row. Far shots use their own recordings, and high tones fade with distance. Steps sound different on concrete, sand and snow.

The tunes are original and played with recorded orchestra instruments. During a match, drums and melody join in as the fight heats up (`src/client/music.ts`). Music and effects have their own volume in the settings.

## How a match works

- Every map has three or five capture points. Stand on one to take it: a neutral point takes 8 seconds, an enemy one has to be freed first. Up to three people make it faster, and the larger group wins a contested point.
- Each point a squad holds gives it 1 score every 10 seconds, and each knockout gives 1 more. The first squad to 250 wins. After 10 minutes the higher score wins.
- There are no rounds. After a knockout the class screen opens, and 5 seconds later the player can return at the base or at a point of their squad. A returning player cannot be hurt for 2.5 seconds, unless they attack.
- Match points pay for better classes: 100 for a knockout, 200 for taking a point, 100 for freeing one, 50 for help, for defending a point and for each knockout in a row. Everybody starts a match at zero. They are separate from shop coins.
- Free places are filled with bots, which take and defend points and buy better classes too.

The numbers are at the top of `src/sim/config.ts` and in `POINTS`, the rules are in `src/sim/world.ts`, and the class screen is `src/client/deploy.ts`.

## Maps and languages

There are seven maps with long lanes, side alleys and several ways to each point. Iron Valley is the largest and has five points. The others are about 140 to 190 metres across: Fuel Depot, Proving Ground (launch pads), Summit Post (slippery pond), Old Harbour, Night Bazaar and Glacier Station. A map is a compact plan in `src/sim/map.ts` plus a look in `src/client/level.ts`. `grow()` in `src/sim/layout.ts` turns the plan into the full size: it moves everything apart, then adds cover, ammo boxes and places to start. The same plan always gives the same map, so server and client agree. The number at the end of a plan sets the size.

## Moving and grenades

Running straight ahead turns into a sprint, C or the slide button slides under shots, and jumping at a tall crate climbs it. Standing or walking, the same key crouches while it is held, and the button crouches until it is tapped again. Crouching makes people smaller, slower, quieter and more accurate (`CROUCH` in `src/sim/config.ts`).

Jumping close to a fence vaults it (`VAULT`, and `vault()` in `src/sim/move.ts`). Nobody can shoot during a vault. Fences stand on the edge between two cells. Rails let bullets and looks through, concrete barriers stop both and hide whoever crouches behind them. `grow()` puts them on every map, and a plan can add its own in `fences`. Bots vault too, when that is shorter than the way around.

Everybody starts a life with a frag grenade, a smoke grenade (blocks sight, for bots too), a flashbang (blinds whoever looks at it) and an incendiary (burning floor). Hold the button to see the path, let go to throw. Helping with a knockout and several knockouts in a row give extra match points.

The interface is in English and Ukrainian. It follows the browser's language, and the menu has a switch. Texts are in `src/client/i18n.ts`, and a test fails when one is missing.

## Look

A stylised military base with no real armies or flags. Colours shared by props, characters and maps are in `src/client/palette.ts`, the interface uses the same ones in `src/client/style.css`, and the logo is `src/client/logo.svg`. Raiders are sand and orange, Wardens are blue.

## After a knockout

The class screen opens after a moment (see above). Until then the camera stays with a team-mate. The arrows next to their name, a click, or A and D pick another one, and V or the button switches between their eyes and a view from behind. Enemies cannot be watched. `src/client/spectate.ts` evens out the movement of whoever is watched.

## Weapons, ammo and looks

Wooden crates let bullets through with less force and fall apart, red barrels explode, everything else holds (`TOUGH` in `src/sim/config.ts`). Each match plays on its own copy of the map (`GameMap.fork()`), and broken things stand again after 75 seconds, once nobody is close.

Seven weapons are shared, and each side has two of its own: Buzzsaw and Lance for Raiders, Tracker and Cryojet for Wardens. Ammo is limited. Green boxes on the map refill it and return after 18 seconds. All stats and descriptions live in `src/sim/config.ts`, and the Arsenal screen is built from them. Where hands, sights and magazines sit is in `src/client/arsenal.ts`, and the models themselves come from `tools/art/arsenal.py`. Weapon ids are older than the names (`organ` is the Warhammer), because saved skins refer to them.

Players choose a hat, face, skin and detail colour. The server checks the choice and shares it with the room.

Tap a skin or a piece of clothing in the inventory, the shop or a case to see it in 3D: drag to turn it, pinch or scroll to come closer, move it with two fingers or the right mouse button, tap twice to start over. Clothes are shown on the player's own figure. `src/client/preview.ts` draws one thing at a time with the renderer and canvas of the game and frees it when the card closes or a match starts. The handling is in `src/client/turn.ts`.

Matches give experience, coins and sometimes a case or a skin. Coins come only from playing and are spent in the shop. Everything is listed in `src/sim/items.ts` with its rank and odds. Skins change looks only, never damage or speed. Skins for the melee weapon can also turn it into a knife, a machete, an axe or a curved blade. For logged-in players the server picks every drop and keeps the inventory; the offline build keeps it in the browser.

Matches against bots run on the player's device, so they never wait for the network. The server notes when such a match starts, checks that the result is possible for the time it took, and pays it once. A cheater could still send an invented result, which is acceptable because items change looks only.

In online rooms the ping is shown next to the buttons at the top. Pick a Railway region close to the players (service Settings, Scale).

How far the stick is pushed sets the walking speed. On a keyboard, hold Shift to walk. Standing still or walking makes shots tighter, and each weapon has its own recoil (`src/sim/config.ts`).

## Progress

Three missions a day, the same for everybody, are drawn in `missionsOf` in `src/sim/progress.ts`. Playing a class raises its mastery up to level 10, which pays coins and unlocks skins at levels 3, 6 and 10. Those skins carry `earn` in `src/sim/items.ts` and never come from cases, the shop or drops. The server works all of it out at the end of a match; the screen is `src/client/progress.ts`.

## Graphics

There are three levels. The full one draws into a target that holds more than white and finishes it in `src/client/post.ts`: glow, sun rays, film colours, sharpening. If the frame rate stays low, `Stage.pace` lowers the resolution first, then drops that step and remembers it. "Simple graphics" in the settings uses cheap materials without shadows (`LITE` in `src/client/look.ts`).

Surfaces reflect the sky of their map (`reflections` in `src/client/level.ts`). People and weapons share one material with all surfaces in one stack of pictures (`src/client/paint.ts`), maps use another (`src/client/surface.ts`), and anything that shines by itself uses `lamp()`. The surfaces stay on the graphics card only, so the page loads again when a phone takes them away. Smoke, dust and fire are one draw call in `src/client/smoke.ts`. The scene keeps a fixed number of lights, because adding one makes the picture stall.

Phones get smaller pictures and simpler models: about 8 MB in the first download, against 14 MB on a computer.

### Models and pictures

The files in `src/client/assets` are built by the scripts in `tools/art`, which run in Blender's Python module (`pip install bpy`). Each script says at its top how to run it: `textures.py` packs surfaces, `props.py` what stands on the maps, `guns.py` weapons and gadgets, `cloth.py`, `heads.py`, `clips.py` and `soldier.py` the fighters. The sounds and the music in `src/client/assets/sound` come from `tools/audio`, which needs only numpy, scipy and ffmpeg. The game itself does not need any of these scripts.

## Layout

- `src/sim` is the whole game without graphics: balance (`config.ts`), map, movement, rules (`world.ts`), bots and rooms. The server and solo play run the same code.
- `src/server` serves the client and hosts rooms over WebSocket.
- `tools/art` builds the models and pictures, `tools/audio` the sounds and music.
- `android` is the Android app around the client.
- `src/client` holds rendering, models, input, sound and screens.

The server decides hits, damage and luck. Clients predict only their own movement, and shots are checked against where targets were on the shooter's screen, up to 400 ms back.
