# Screenpipe desktop integration follow-ups

Reviewed 2026-10-16 against [PR #9](https://github.com/SemStassen/recount/pull/9), head `2429d4b57ac6e21a33adbd9550de467dae32c02f`. Safe shell cleanup and local-source enforcement were subsequently authorized. Current behavior and commands belong in the [native build guide](../../apps/desktop/scripts/screenpipe/README.md) and [fork provenance](../../apps/desktop/native/screenpipe/UPSTREAM.md). This note retains the unresolved integration questions; proposals do not authorize their implementation.

## Direction to preserve

Keep useful engine features: capture, accessibility/OCR extraction, enrichment/labelling, audio, sync, agents, pipes, local storage, and queries. The cleanup concerns Screenpipe's former desktop shell. The review found no confirmed regression in Recount's existing macOS capture/extraction/local Swift classifier path; it did not execute capture or inference. [Architecture](../architecture.md) and [ADR-0007](../adr/0007-separate-capture-intent-from-history-availability.md) own runtime lifetime and local-data requirements.

## Calendar integrations: defer implementation, use Effect

The user prefers fetching, polling, retries, normalization, and lifetime in the Effect background recorder. Use a thin native EventKit adapter only where macOS calendar access requires it. Reuse useful reviewed behavior without porting Tauri `AppHandle`, plugin-store, or application-state machinery.

The deleted [Tauri startup at local commit 52bc487](https://github.com/SemStassen/recount/blob/52bc4877302cbced4e8d36fb5d4ed8b7c4252753/native/screenpipe/apps/screenpipe-app-tauri/src-tauri/src/main.rs#L1796-L1811) launched Apple Calendar, ICS, and Google Calendar publishers. Their implementations remain recoverable from that commit. The surviving [meeting detector](../../apps/desktop/native/screenpipe/crates/screenpipe-engine/src/meeting_detector.rs) receives calendar events and uses overlapping event titles/attendees for enrichment.

Recount's prior CLI never started those publishers, so this is a feature to recover rather than a new recorder regression. Preserve the engine receiver while deciding the replacement event contract. Calendar work remains deferred.

## Notification/focus bridge: decide product behavior first

The deleted [Tauri server](https://github.com/SemStassen/recount/blob/52bc4877302cbced4e8d36fb5d4ed8b7c4252753/native/screenpipe/apps/screenpipe-app-tauri/src-tauri/src/server.rs#L242-L265) handled `/notify` and `/focus` on port 11435. Surviving [pipe prompts](../../apps/desktop/native/screenpipe/crates/screenpipe-core/src/pipes/mod.rs), [MCP notification tools](../../apps/desktop/native/screenpipe/packages/screenpipe-mcp/src/index.ts), and browser-extension [options](../../apps/desktop/native/screenpipe/packages/browser-extension/src/options.ts)/[popup](../../apps/desktop/native/screenpipe/packages/browser-extension/src/popup.ts) still refer to it.

If these behaviors are wanted, Recount's Electron runtimes should own notification display and dashboard focus. Extend its existing [authenticated product RPC](../../apps/desktop/src/shared/recorder-connection/protocol.ts) where communication is needed, and decide how native/pipe callers enter that interface. Avoid copying the former unauthenticated daemon wholesale. Preserve pipes and event processing. This bridge was also absent from prior Recount CLI execution; migration is outside the safe-cleanup task.

## Retained test fixtures and live persistence

The native core tests and [coverage map](../../apps/desktop/native/screenpipe/coverage/README.md) remain. Mixed `scripts/legacy-verification/e2e` capture/API/permissions/lifecycle fixtures still need adaptation to Recount; inspect them before manual execution, because some contain old desktop automation or process control. Removing shell-only suites does not establish real-Electron or hardware coverage.

Keep `store.bin` support: [CLI login](../../apps/desktop/native/screenpipe/crates/screenpipe-engine/src/cli/login.rs), [pipe presets](../../apps/desktop/native/screenpipe/crates/screenpipe-core/src/pipes/mod.rs), and [sync settings](../../apps/desktop/native/screenpipe/crates/screenpipe-engine/src/sync_api.rs) still consume it. Recount's [Capture Enabled preference](../../apps/desktop/src/recorder/preference-store.ts) has separate ownership.

## Remaining verification

- [ ] Decide and implement notification/focus ownership if required.
- [ ] Implement Effect calendar integrations when prioritized, preserving meeting enrichment.
- [ ] Adapt retained manual fixtures and validate capture, extraction, labelling, and any new integrations on hardware.
- [ ] Establish Windows native build/runtime evidence separately; fixture checks alone do not establish support.
