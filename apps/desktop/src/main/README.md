# Main process

The one Electron process that lives in the menu bar. It runs the Recorder for its whole lifetime and opens the dashboard window on demand, so closing the dashboard or losing its renderer never stops capture.

[Lifecycle](lifecycle.ts) owns the app menu, opening the dashboard on launch, activate, and second launches, and running the Recorder. The [tray](tray.ts) and [app menu](lifecycle.ts) offer Quit Recount; the dashboard's Cmd+Q only closes its window. [The main window](main-window.ts) owns the dashboard, its Dock icon, and its navigation policy; [register-ipc](register-ipc.ts) and [ipc-handlers](ipc-handlers.ts) serve the renderer's requests from the [Recorder](recorder/README.md) and [Work Suggestions](work-suggestions). The [updater](updater.ts) downloads releases in packaged macOS builds, and the tray offers Restart to Install once one is ready.

Start at [the entry point](index.ts); [composition.ts](composition.ts) assembles the dependencies. See the [desktop guide](../../README.md) for request paths and development.
