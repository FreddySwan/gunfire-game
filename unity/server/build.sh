#!/bin/sh
# Builds the program that runs matches for the game server, with its data, into a folder.
set -e
to=$(mkdir -p "$1" && cd "$1" && pwd)
cd "$(dirname "$0")"
dotnet publish -c Release -r linux-x64 -o obj/out
cp obj/out/arena "$to/arena"
python3 ../tools/arena.py "$to/files"
