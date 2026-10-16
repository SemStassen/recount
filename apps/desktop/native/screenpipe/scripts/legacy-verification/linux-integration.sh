#!/bin/bash

log() {
    echo -e "\e[1;34m[INFO]\e[0m $1"
}
export XDG_SESSION_TYPE="x11"
export WAYLAND_DISPLAY=""

# Resolve the native workspace from this manual fixture, independent of a devcontainer.
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 1

log "Installing dependencies"
scripts/legacy-verification/install_dependencies.sh

log "Verifying Tesseract installation"
scripts/legacy-verification/verify_tesseract.sh

log "Building CLI"
cargo build --release

log "Setting up virtual display with window manager"

Xvfb :99 -ac -screen 0 1280x1024x24 &
sleep 3
export DISPLAY=:99
mkdir -p ~/.config/openbox
echo '<openbox_config><menu><file>menu.xml</file></menu></openbox_config>' > ~/.config/openbox/rc.xml
openbox --config-file ~/.config/openbox/rc.xml &
sleep 3
xterm -fa 'Liberation Mono' -fs 10 -e "while true; do echo 'Keeping xterm open'; sleep 60; done" &
sleep 3
xdpyinfo || echo "xdpyinfo failed"
xrandr || echo "xrandr failed"
xwininfo -root -children || echo "xwininfo failed"

log "Setting up audio"
scripts/legacy-verification/setup_audio.sh

log "Running Screenpipe"
scripts/legacy-verification/run_screenpipe.sh

log "Testing OCR"
scripts/legacy-verification/test_ocr.sh

log "Testing Audio Capture"
scripts/legacy-verification/test_audio_capture.sh

log "Stopping Screenpipe"
scripts/legacy-verification/stop_screenpipe.sh

log "Checking for crashes and expected behavior"
scripts/legacy-verification/check_logs.sh

log "Checking final storage usage"
du -ha ~/.screenpipe/data
