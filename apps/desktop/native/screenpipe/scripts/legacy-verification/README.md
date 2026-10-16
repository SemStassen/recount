# Historical manual verification fixtures

These capture, OCR, audio, permissions, API and lifecycle fixtures were retained from the imported fork when its upstream GitHub automation was removed. Paths within this directory and the retained `linux-integration.sh` entry point were updated; the suites have not been adapted to Recount’s desktop runtime.

They are outside `ready:all`. Inspect a selected script before manual use: some install system dependencies, operate audio/display devices, automate the former desktop app or terminate processes. They are not the maintained verification lane. Use the desktop [native build guide](../../../../scripts/screenpipe/README.md) for Recount’s checks and isolated collector/package smoke tests.
