#!/usr/bin/env bash
# For a dedicated emulator. This does not clear the installed wardrobe.
set -euo pipefail
cd "$(dirname "$0")/.."
adb wait-for-device
until [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ]; do sleep 4; done
adb install --no-incremental -r build/Garderob.apk
adb shell am start -W -n ru.garderob.local/.MainActivity
adb shell pm path ru.garderob.local
sleep "${RENDER_WAIT:-8}"
adb exec-out screencap -p > build/android-home.png
adb shell pidof ru.garderob.local
echo 'Снимок для проверки сохранён в build/android-home.png'
