#!/usr/bin/env bash
# Builds the Android app into android/build/gunfire.apk from the current sources.
#   ANDROID_KEYSTORE       signing key; without it a throwaway test key is used
#   ANDROID_KEYSTORE_PASS  its password
set -euo pipefail
cd "$(dirname "$0")/.."
for t in aapt apksigner zipalign dalvik-exchange javac keytool; do
  command -v "$t" >/dev/null || { echo "Missing $t. On Ubuntu or Debian: sudo apt install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 default-jdk" >&2; exit 1; }
done
SDK=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
OUT=android/build; rm -rf "$OUT"; mkdir -p "$OUT"/{gen,classes,stubs}
# Every commit raises the number, so a newer build installs over an older one.
CODE=$(git rev-list --count HEAD); NAME=$(node -p "require('./package.json').version").$CODE

npx vite build --outDir "$OUT/www" --emptyOutDir
# Large pictures are for computers only.
rm -f "$OUT"/www/assets/*.hi.*.webp
aapt package -f -m -J "$OUT/gen" -M android/AndroidManifest.xml -S android/res -A "$OUT/www" -I "$SDK" \
  --min-sdk-version 26 --target-sdk-version 34 --version-code "$CODE" --version-name "$NAME" -F "$OUT/raw.apk"
# dalvik-exchange reads Java 8 class files.
javac --release 8 -Xlint:-options -cp "$SDK" -d "$OUT/stubs" android/stubs/android/webkit/*.java
find android/java "$OUT/gen" -name '*.java' -print0 | xargs -0 javac --release 8 -Xlint:-options -cp "$SDK:$OUT/stubs" -d "$OUT/classes"
dalvik-exchange --dex --min-sdk-version=26 --output="$OUT/classes.dex" "$OUT/classes"
(cd "$OUT" && aapt add raw.apk classes.dex >/dev/null)
zipalign -f 4 "$OUT/raw.apk" "$OUT/aligned.apk"

if [ -z "${ANDROID_KEYSTORE:-}" ]; then
  echo "No ANDROID_KEYSTORE: signing with a throwaway key. This build cannot update an installed release." >&2
  ANDROID_KEYSTORE=$OUT/test.jks ANDROID_KEYSTORE_PASS=gunfire
  keytool -genkeypair -keystore "$ANDROID_KEYSTORE" -storepass "$ANDROID_KEYSTORE_PASS" -alias gunfire -keyalg RSA -keysize 2048 -validity 10000 -dname CN=Gunfire 2>/dev/null
fi
export ANDROID_KEYSTORE_PASS
apksigner sign --ks "$ANDROID_KEYSTORE" --ks-pass env:ANDROID_KEYSTORE_PASS --min-sdk-version 26 --out "$OUT/gunfire.apk" "$OUT/aligned.apk"
apksigner verify --min-sdk-version 26 "$OUT/gunfire.apk"
echo "$OUT/gunfire.apk, version $NAME"
