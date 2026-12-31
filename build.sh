#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_HOME:?Укажите путь к Android SDK}"
sdk="${PLATFORM:-$ANDROID_HOME/platforms/android-35}/android.jar"
tools="${BUILD_TOOLS:-$ANDROID_HOME/build-tools/35.0.0}"
src=app/src/main
out=build/android
mkdir -p "$out" build
stage=$(mktemp -d "$out/run-XXXXXX")
mkdir -p "$stage/classes"
sed 's/<manifest /<manifest package="ru.garderob.local" /' "$src/AndroidManifest.xml" > "$stage/AndroidManifest.xml"
"$tools/aapt2" compile --dir "$src/res" -o "$stage/res.zip"
"$tools/aapt2" link -I "$sdk" --manifest "$stage/AndroidManifest.xml" -A "$src/assets" \
 --min-sdk-version 26 --target-sdk-version 35 --version-code 8 --version-name 3.2.1 \
 "$stage/res.zip" -o "$stage/app.apk"
javac --release 8 -encoding UTF-8 -cp "$sdk" -d "$stage/classes" "$src"/java/ru/garderob/local/*.java
"$tools/d8" --min-api 26 --lib "$sdk" --output "$stage" "$stage"/classes/ru/garderob/local/*.class
(cd "$stage" && zip -q app.apk classes.dex)
"$tools/zipalign" -f 4 "$stage/app.apk" "$stage/aligned.apk"
key="${KEYSTORE:-build/debug.keystore}"
if [[ ! -f "$key" && -z "${KEYSTORE:-}" ]]; then
 keytool -genkeypair -keystore "$key" -storepass android -keypass android -alias androiddebugkey \
  -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Garderob Development"
fi
export SIGN_PASS="${SIGN_PASS:-android}"
"$tools/apksigner" sign --ks "$key" --ks-pass env:SIGN_PASS --out build/Garderob.apk "$stage/aligned.apk"
"$tools/apksigner" verify --verbose build/Garderob.apk
"$tools/aapt" dump badging build/Garderob.apk | sed -n "1,12p"
