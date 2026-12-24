#!/bin/sh
# Builds the game for Android and for browsers. Run it from the folder of the repository after `npm ci`:
#   GODOT=/path/to/godot KEYSTORE=/path/to/file.jks KEYPASS=... sh godot/build.sh
# Godot 4.7.2 needs its export templates installed, and the paths of Java and the Android tools in its editor settings.
set -e
node godot/tools/bake.mjs
python3 godot/tools/pack.py
"$GODOT" --headless --path godot --import
# Pictures of the maps for the menu. This step needs a screen, a pretended one will do
"$GODOT" --path godot --rendering-driver opengl3 -s res://tools/cards.gd -- --demo --map=brine --map=fair --map=peak --map=harbour --map=bazaar --map=glacier --map=valley
mkdir -p godot/build
"$GODOT" --headless --path godot --import
"$GODOT" --headless --path godot -s res://tests/match.gd
"$GODOT" --headless --path godot --fixed-fps 30 -s res://tests/touch.gd
GODOT_ANDROID_KEYSTORE_RELEASE_PATH="$KEYSTORE" GODOT_ANDROID_KEYSTORE_RELEASE_USER=godot GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD="$KEYPASS" \
	"$GODOT" --headless --path godot --export-release Android build/gunfire-godot.apk
mkdir -p godot/build/web
"$GODOT" --headless --path godot --export-release Web build/web/index.html
node godot/tools/split.mjs godot/build/web
