#!/bin/sh
# Builds the Unity version. Run it from the folder of the repository after `npm ci`:
#   UNITY=/path/to/Unity KEYSTORE=/path/to/file.jks KEYPASS=... sh unity/build.sh
# Unity 6000.3.31f1 needs its Android and Web modules and an activated licence. Both builds end up in unity/build.
set -e
node unity/tools/bake.mjs
python3 unity/tools/pack.py
node unity/tools/icons.mjs
run() { "$UNITY" -batchmode -nographics -quit -projectPath unity -logFile - "$@"; }
run -executeMethod Gunfire.Build.Prepare
run -executeMethod Gunfire.Build.Check
run -buildTarget Android -executeMethod Gunfire.Build.Android
run -buildTarget WebGL -executeMethod Gunfire.Build.Web
sh unity/tools/web.sh unity/build/web/Build
