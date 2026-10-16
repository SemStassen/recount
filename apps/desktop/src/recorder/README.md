# Recorder

The independent background runtime owns Screen Capture and local history for the OS user. Its lifetime is independent of the dashboard, sign-in, and selected Workspace.

[Recorder](recorder.ts) keeps capture intent, eligibility, state transitions, and session ownership together. Tray controls, power events, and local RPC all use that owner. The collector session contract lets the Screenpipe adapter handle native process and HTTP details while Recorder controls when a session may exist.

Start at [start.ts](start.ts); [composition.ts](composition.ts) assembles its dependencies. See the [ownership decision](../../../../docs/adr/0007-separate-capture-intent-from-history-availability.md) for the rationale and current history limitation.
