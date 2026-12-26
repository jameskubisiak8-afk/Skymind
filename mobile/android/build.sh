#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
node mobile/build.mjs
root="$PWD/mobile"
out="$root/out"
sdk="${ANDROID_HOME:-}"
bt="${BUILD_TOOLS:-$sdk/build-tools/35.0.0}"
platform="${ANDROID_JAR:-$sdk/platforms/android-35/android.jar}"
cd "$root/android"
temp=$(mktemp -d "$out/android.XXXXXX")
mkdir -p "$temp"/{classes,assets}
cp "$out/index.html" "$temp/assets"
"$bt/aapt2" compile --dir res -o "$temp/res.zip"
"$bt/aapt2" link -I "$platform" --manifest AndroidManifest.xml -A "$temp/assets" -o "$temp/base.apk" "$temp/res.zip"
compiler=(javac)
if [[ -n "${ECJ_JAR:-}" ]]; then compiler=(java -jar "$ECJ_JAR"); fi
"${compiler[@]}" -source 8 -target 8 -bootclasspath "$platform:$bt/core-lambda-stubs.jar" -d "$temp/classes" MainActivity.java
cd "$temp"
"$bt/d8" --min-api 26 --lib "$platform" --output . classes/app/skymind/phone/*.class
zip -q base.apk classes.dex
"$bt/zipalign" -f -p 4 base.apk aligned.apk
key="$out/debug.keystore"
if [[ ! -e "$key" ]]; then
  keytool -genkeypair -keystore "$key" -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 3650 -dname 'CN=SkyMind Local Debug'
fi
"$bt/apksigner" sign --ks "$key" --ks-pass pass:android --out "$out/SkyMind.apk" aligned.apk
"$bt/apksigner" verify --verbose "$out/SkyMind.apk"
