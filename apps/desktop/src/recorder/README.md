# Recorder

The main-process service that owns Screen Capture and local history for the OS user. It runs for the whole process lifetime, independently of the dashboard window, sign-in, and selected Workspace.

[Recorder](recorder.ts) keeps capture intent, eligibility, state transitions, and session ownership together. Tray controls, power events, and IPC all use that owner. The recording engine session contract lets the Screenpipe adapter handle native process and HTTP details while Recorder separately owns the persistent query-service session and scoped capture sessions. Disabling capture releases only its capture session; history reads belong to the query-service scope.

Start at [recorder.ts](recorder.ts); [the main-process composition](../main/composition.ts) assembles its dependencies. See the [ownership decision](../../../../docs/adr/0007-separate-capture-intent-from-history-availability.md) for the rationale and capture/history lifetime contract.
