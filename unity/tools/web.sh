#!/bin/sh
# Packs the large files of the browser version. The page unpacks them itself, so it does not matter how a server is set up.
set -e
cd "$1"
for f in astc.data dxt.data; do
  [ -f $f ] || continue
  gzip -9 -n -c $f > $f.bin
  split -n 2 --numeric-suffixes=1 -a 1 --additional-suffix=.bin $f.bin $f.
  rm $f $f.bin
done
if [ -f web.wasm ]; then gzip -9 -n -c web.wasm > web.wasm.bin; rm web.wasm; fi
