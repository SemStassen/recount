# Application

The interactive desktop runtime hosts the shared Recount UI and supplies its native capabilities. It can close or crash while the recorder continues capturing.

The main process owns windows, trusted native requests, and on-demand Work Suggestions. Preload gives the renderer a narrow bridge; the renderer adapts that bridge to the shared UI's host contracts. This keeps Electron and local evidence processing out of shared UI code.

Start at [start.ts](start.ts); [main/composition.ts](main/composition.ts) assembles its dependencies. See the [desktop guide](../../README.md) for request paths and development.
