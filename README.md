# Christmas Party Arcade

A 5-in-1 holiday party game hub for Android TV, tablets and phones: **Christmas Color Cards**, **Say the Word On Beat**,
**Trivia Time**, **Christmas Chain** and **Christmas Sets and Runs**, all wrapped in one festive "Choose Your Game"
screen. Built to be played on a TV from the couch, with D-pad / remote support, phones as controllers, and
local Wi-Fi or online multiplayer.

Android package: `com.mike.christmasarcade1` · v4.1.0 (versionCode 32).

## Screenshots

![Hub](docs/screenshots/hub-choose-your-game.jpg)

| Christmas Color Cards | Say the Word On Beat |
|---|---|
| ![Color Cards](docs/screenshots/color-cards.jpg) | ![Say the Word](docs/screenshots/say-the-word-on-beat.jpg) |

Captures are real renders of the web assets in this repo (headless Chrome at 1280x720), not mock-ups.

## Features
- **Christmas Color Cards**, a classic shedding-card game: stacking, 7-0, jump-in, challenges, No Mercy, house rules, turn timer,
  smart bots (that forget to call "ONE!"), canvas-rendered card faces with festive art, and a skating-penguin table.
- **Say the Word On Beat**: say each picture's name when it lights up; multiple themes/modes (original, carols,
  colored, Thanksgiving), many recorded voice sets, auto-advance.
- **Trivia Time**, **Christmas Chain**, **Christmas Sets and Runs**.
- **Multiplayer for every game**: hub lobby with host code and a big join number pad; native **local Wi-Fi** transport
  (`NetBridge` / `LanCore`) plus **online** play over PeerJS; reconnect with grace period, mid-game join (Color Cards, Trivia),
  host-authoritative state.
- TV-first UI: D-pad focus everywhere, large readable text, ambient animations (toggle in the lobby), button sounds.
- Optional background music player with shuffle / volume (bring your own tracks, see below).

## Tech stack
- Web app: plain HTML / CSS / JavaScript (no framework) in `site/`, canvas + SVG rendering, [PeerJS](https://peerjs.com) (MIT) for online play.
- Android: minimal Java WebView wrapper (`android/src`) with a native Wi-Fi bridge (`NetBridge`, `LanCore`: UDP discovery + HTTP channel),
  built with the raw SDK tools (aapt2, d8, zipalign, apksigner) via `build.sh`. minSdk 22, targetSdk 33.
- Test/dev harness (`tools/*.js`): Node + headless browser scripts for smoke tests, end-to-end multiplayer flows, D-pad TV checks and perf traces.

## Build
Prerequisites: Android SDK (platform android-34, build-tools 34.0.0), JDK 11+, Python 3.

```bash
export ANDROID_HOME=/path/to/android-sdk
export JAVA_HOME=/path/to/jdk
# Sign with YOUR OWN keystore. Nothing secret lives in this repo.
export KEYSTORE=/path/to/my-release.keystore KEY_ALIAS=my-alias KS_PASS='my-keystore-password'
./build.sh 32 4.1.0 ChristmasPartyArcade.apk
adb install -r ChristmasPartyArcade.apk
```

Create a keystore with `keytool -genkeypair -v -keystore my-release.keystore -alias my-alias -keyalg RSA -keysize 2048 -validity 10000`.

You can also open `site/index.html` through any static web server to play in a desktop browser.

### Music
The background music tracks are **not included** (copyright) (`site/music/song_01.m4a` ... `song_38.m4a`). Drop your own
licensed `.m4a` files there (same names) to enable the music player; without them the games run silently.

## Project layout
    site/                  the games (index.html = hub + Trivia Time, uno.html (Color Cards), saytheword.html, sequence.html (Chain), phase10.html (Sets and Runs), xnet.js transport, ...)
    android/src/           Java WebView wrapper + native Wi-Fi bridge
    android/res/           launcher icons, TV banner, theme
    manifest.tmpl.xml      Android manifest template
    build.sh               one-command build and sign
    tools/                 test harness scripts

## Credits and license
Code: MIT (see `LICENSE`). PeerJS is MIT (`site/peerjs.LICENSE.txt`); the Fredoka font is under the SIL OFL (`site/fonts/Fredoka-OFL.txt`).

## Notes
- Game names in this repo are neutral descriptive names. The games are original implementations of generic card / word / trivia mechanics and are not affiliated with any commercial game publisher.
- Voice: the Say the Word game ships generated text-to-speech voice sets only. Personal voice recordings and backing-music beds were removed; "Voice: Mine" lets a player record their own at runtime.
