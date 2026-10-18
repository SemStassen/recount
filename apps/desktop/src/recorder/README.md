# Recorder

The independent background runtime owns Screen Capture and local history for the OS user. Its lifetime is independent of the dashboard, sign-in, and selected Workspace.

[Recorder](recorder.ts) keeps capture intent, eligibility, state transitions, and session ownership together. Tray controls, power events, and local RPC all use that owner. The recording engine session contract lets the Screenpipe adapter handle native process and HTTP details while Recorder separately owns the persistent query-service session and scoped capture sessions. Disabling capture releases only its capture session; history reads belong to the query-service scope.

Start at [start.ts](start.ts); [composition.ts](composition.ts) assembles its dependencies. See the [ownership decision](../../../../docs/adr/0007-separate-capture-intent-from-history-availability.md) for the rationale and capture/history lifetime contract.
