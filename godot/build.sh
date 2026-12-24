#!/bin/sh
# Builds the trial for Android. Run it from the folder of the repository after `npm ci`:
#   GODOT=/path/to/godot KEYSTORE=/path/to/file.jks KEYPASS=... sh godot/build.sh
# Godot 4.7.2 needs its export templates installed, and the paths of Java and the Android tools in its editor settings.
set -e
node godot/tools/bake.mjs
python3 godot/tools/pack.py
mkdir -p godot/build
"$GODOT" --headless --path godot --import
"$GODOT" --headless --path godot -s res://tests/match.gd
"$GODOT" --headless --path godot --fixed-fps 30 -s res://tests/touch.gd
GODOT_ANDROID_KEYSTORE_RELEASE_PATH="$KEYSTORE" GODOT_ANDROID_KEYSTORE_RELEASE_USER=godot GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD="$KEYPASS" \
	"$GODOT" --headless --path godot --export-release Android build/gunfire-godot.apk
