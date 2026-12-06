#!/bin/bash
# Build + sign the Christmas Party Arcade APK (WebView wrapper around ./site with a native Wi-Fi bridge).
# Usage: ./build.sh <versionCode> <versionName> <out.apk>      e.g. ./build.sh 32 4.1.0 ChristmasPartyArcade.apk
#
# Required environment (nothing secret is stored in this repo):
#   ANDROID_HOME  Android SDK with platform android-34 and build-tools 34.0.0 (aapt2, d8, zipalign, apksigner)
#   JAVA_HOME     JDK 11+ (optional if javac is on PATH)
#   KEYSTORE      path to YOUR signing keystore      KEY_ALIAS  its alias
#   KS_PASS       keystore password                  KEY_PASS   key password (defaults to KS_PASS)
set -euo pipefail
VC=${1:?versionCode}; VN=${2:?versionName}; OUT=$(realpath -m "${3:?out.apk}")
: "${ANDROID_HOME:?set ANDROID_HOME}"; : "${KEYSTORE:?set KEYSTORE}"; : "${KEY_ALIAS:?set KEY_ALIAS}"; : "${KS_PASS:?set KS_PASS}"; : "${KEY_PASS:=$KS_PASS}"
export KS_PASS KEY_PASS
[ -n "${JAVA_HOME:-}" ] && export PATH="$JAVA_HOME/bin:$PATH"
R="$(cd "$(dirname "$0")" && pwd)"; B=$R/build
BT=$ANDROID_HOME/build-tools/34.0.0; AJ=$ANDROID_HOME/platforms/android-34/android.jar
rm -rf "$B" && mkdir -p "$B/gen" "$B/cls" "$B/src/com/mike/saythewordtrivia" "$B/assets"
cp "$R"/android/src/com/mike/saythewordtrivia/*.java "$B/src/com/mike/saythewordtrivia/"
cp -r "$R"/site/. "$B/assets/" && rm -f "$B/assets/uno-base.html"
NP='<uses-permission android:name="android.permission.INTERNET"/>\n<uses-permission android:name="android.permission.ACCESS_WIFI_STATE"/>\n<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE"/>\n<uses-permission android:name="android.permission.CHANGE_WIFI_MULTICAST_STATE"/>'
sed -e "s#@@NETPERMS@@#$NP#" -e 's#@@CLEARTEXT@@#android:usesCleartextTraffic="true"#' "$R/manifest.tmpl.xml" > "$B/AndroidManifest.xml"
"$BT/aapt2" compile --dir "$R/android/res" -o "$B/res.zip"
"$BT/aapt2" link -o "$B/base.apk" -I "$AJ" --manifest "$B/AndroidManifest.xml" -A "$B/assets" --java "$B/gen" --custom-package com.mike.saythewordtrivia \
  --version-code "$VC" --version-name "$VN" --min-sdk-version 22 --target-sdk-version 33 "$B/res.zip"
javac -Xlint:-options -nowarn -source 8 -target 8 -bootclasspath "$AJ" -classpath "$AJ" -d "$B/cls" $(find "$B/gen" "$B/src" -name '*.java')
"$BT/d8" --min-api 22 --lib "$AJ" --output "$B" $(find "$B/cls" -name '*.class')
cd "$B" && cp base.apk u.apk && python3 -c "
import zipfile;z=zipfile.ZipFile('u.apk','a',zipfile.ZIP_DEFLATED);z.write('classes.dex','classes.dex');z.close()"
"$BT/zipalign" -f -p 4 u.apk a.apk
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-key-alias "$KEY_ALIAS" --ks-pass env:KS_PASS --key-pass env:KEY_PASS \
  --v1-signing-enabled true --v2-signing-enabled true --out "$OUT" a.apk
"$BT/apksigner" verify --verbose "$OUT" | head -4
ls -la "$OUT"
