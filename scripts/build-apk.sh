#!/bin/bash
# Build & sign the TV Photo Frame WebView APK with aapt2 + javac + d8 + apksigner
set -euo pipefail

BASE=/home/z/my-project
SDK=$BASE/android-sdk
BT=$SDK/android-14
PLATFORM=$SDK/android-34/android.jar
SRC=$BASE/android
OUT=$BASE/android/build
APK_OUT=$BASE/download/TVPhotoFrame.apk

rm -rf "$OUT"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex"

echo "[1/7] aapt2 compile resources"
"$BT/aapt2" compile --dir "$SRC/res" -o "$OUT/res.zip"

echo "[2/7] aapt2 link -> base.apk + R.java"
"$BT/aapt2" link -o "$OUT/base.apk" \
  -I "$PLATFORM" \
  --manifest "$SRC/AndroidManifest.xml" \
  -R "$OUT/res.zip" \
  -A "$SRC/assets" \
  --java "$OUT/gen" \
  --auto-add-overlay \
  --min-sdk-version 21 --target-sdk-version 34

echo "[3/7] ecj compile"
java -jar "$SDK/ecj.jar" -nowarn -g:none \
  -source 1.8 -target 1.8 \
  -classpath "$PLATFORM" \
  -d "$OUT/classes" \
  $(find "$OUT/gen" "$SRC/src" -name "*.java") 2>&1 | grep -viE "warning|bootstrap|deprecat" || true

# compile must succeed — verify classes exist
test -n "$(find "$OUT/classes" -name '*.class')" || { echo "compile produced no classes"; exit 1; }

echo "[4/7] d8 dex"
"$BT/d8" --release --lib "$PLATFORM" --min-api 21 \
  --output "$OUT/dex" \
  $(find "$OUT/classes" -name "*.class")

echo "[5/7] add classes.dex to APK"
(cd "$OUT/dex" && zip -q "$OUT/base.apk" classes.dex)

echo "[6/7] zipalign"
"$BT/zipalign" -f 4 "$OUT/base.apk" "$OUT/aligned.apk"

echo "[7/7] sign"
if [ ! -f "$SRC/debug.keystore" ]; then
  keytool -genkeypair -keystore "$SRC/debug.keystore" \
    -storepass android -keypass android -alias tvphotoframe \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=TV Photo Frame, O=Zai, C=CN" 2>/dev/null
fi
"$BT/apksigner" sign --ks "$SRC/debug.keystore" \
  --ks-pass pass:android --key-pass pass:android \
  --out "$APK_OUT" "$OUT/aligned.apk"

"$BT/apksigner" verify "$APK_OUT" && echo "SIGNED OK -> $APK_OUT"
ls -lh "$APK_OUT"
