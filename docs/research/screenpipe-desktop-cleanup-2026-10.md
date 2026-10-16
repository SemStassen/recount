# Screenpipe desktop-shell cleanup

Date: 2026-10-16. Reviewed [PR #9](https://github.com/SemStassen/recount/pull/9), base `c4c982283179f2a5e57ca1514d27d0ef61b1307a`, head `2429d4b57ac6e21a33adbd9550de467dae32c02f`; Tauri removal comparison: `52bc4877302cbced4e8d36fb5d4ed8b7c4252753..2429d4b57ac6e21a33adbd9550de467dae32c02f`.

Research findings and proposals below do not authorize implementation or replace [architecture](../architecture.md) or [ADR-0007](../adr/0007-separate-capture-intent-from-history-availability.md). No application or native implementation was changed as part of this review.

## User direction

Keep useful engine features. Cleanup concerns leftovers from Screenpipe's desktop shell that can be removed or moved into Recount desktop; it does not mean broadly removing audio, sync, cloud, agents, or pipes.

The user prefers calendar integrations in Effect. Proposed ownership: fetching, polling, retries, normalization, and lifetime in the background recorder, with a thin native EventKit adapter only where necessary. Do not port Tauri `AppHandle`, plugin-store, or application-state machinery.

## Review findings

### Standards: one P2 licensing-boundary footgun

[CLI MCP setup/update](../../native/screenpipe/crates/screenpipe-engine/src/cli/mcp.rs), lines 137–145 and 280–283, downloads official Screenpipe `main`. Both the imported [.claude CLI skill](../../native/screenpipe/.claude/skills/screenpipe-cli/SKILL.md) and [bundled CLI skill](../../native/screenpipe/crates/screenpipe-core/assets/skills/screenpipe-cli/SKILL.md), line 8, recommend `screenpipe@latest`. These bypass the [MIT provenance boundary](../../AGENTS.md#screenpipe-licensing-constraint).

Use local/reviewed immutable sources, or remove only the installer/update convenience path. This does not run during normal `record` startup and does not establish that later upstream code was fetched. No upstream fetches or installer execution occurred during review.

### Spec: no confirmed current-path regression

Capture, accessibility/OCR extraction, and app/window/browser metadata remain in the [engine pipeline](../../native/screenpipe/crates/screenpipe-engine/src/event_driven_capture.rs). Recount's [classifier adapter](../../apps/desktop/src/application/main/work-suggestions/apple-work-classifier.ts) and [Swift implementation](../../apps/desktop/native/work-classifier.swift) remain independent of Tauri. The inspected dependency graph contained 14 Screenpipe crates and no Tauri dependency.

Runtime capture/inference was not run. Earlier verification reported `ready:all`, macOS release builds, and 30 event tests passing; opt-in capture smoke was skipped. Windows fixture checks do not establish a Windows native build or runtime. See the [verification guide](../../apps/desktop/scripts/screenpipe/README.md). Calendar and notification ownership caveats follow.

## Cleanup and migration proposals

### Calendar: recover useful behavior through Effect

Deleted [Tauri startup at 52bc487, lines 1796–1811](https://github.com/SemStassen/recount/blob/52bc4877302cbced4e8d36fb5d4ed8b7c4252753/native/screenpipe/apps/screenpipe-app-tauri/src-tauri/src/main.rs#L1796-L1811) launched Apple Calendar, ICS, and Google Calendar publishers. [The Apple module](https://github.com/SemStassen/recount/blob/52bc4877302cbced4e8d36fb5d4ed8b7c4252753/native/screenpipe/apps/screenpipe-app-tauri/src-tauri/src/calendar.rs#L5-L10) documents the background publisher for meeting detection. All three implementations remain recoverable from local `52bc487`.

The surviving [meeting detector](../../native/screenpipe/crates/screenpipe-engine/src/meeting_detector.rs) subscribes at line 2629 and enriches overlapping meetings at line 3015. Publisher source capability was lost, but Recount's prior CLI never started those publishers: this is an inherited availability gap, not a current recorder regression. Preserve the receiver while implementing Effect replacements using reviewed local source.

### Dead Tauri variants and origins

Remove `check_screen_recording_tauri` variants and dedicated tests from [permissions](../../native/screenpipe/crates/screenpipe-core/src/permissions.rs), lines 232/246: no production caller remains. Keep the CLI `check_screen_recording` probe and accessibility checks. Remove obsolete `tauri://localhost` and `http://tauri.localhost` CORS origins from [server configuration](../../native/screenpipe/crates/screenpipe-engine/src/server.rs), lines 622–623; retain recording/query routes.

### Notification/focus bridge

The deleted [Tauri server](https://github.com/SemStassen/recount/blob/52bc4877302cbced4e8d36fb5d4ed8b7c4252753/native/screenpipe/apps/screenpipe-app-tauri/src-tauri/src/server.rs#L242-L265) handled `/notify` and `/focus`. Surviving callers target its absent port 11435: [pipe instructions](../../native/screenpipe/crates/screenpipe-core/src/pipes/mod.rs), line 4231; [MCP notification tool](../../native/screenpipe/packages/screenpipe-mcp/src/index.ts), lines 1458–1470; browser-extension [options](../../native/screenpipe/packages/browser-extension/src/options.ts), line 54, and [popup](../../native/screenpipe/packages/browser-extension/src/popup.ts), line 19.

If retained, Recount's Electron runtimes should own notifications/dashboard focus, extending its [authenticated product RPC](../../apps/desktop/src/shared/recorder-connection/client.ts) and [private contracts](../../apps/desktop/src/shared/recorder-connection/protocol.ts) where needed. Decide the engine-to-product entry point rather than copying the old daemon. Keep pipes and engine events. This shell bridge was also absent from prior Recount CLI execution.

### Shell-only tests, reports, and instructions

The retained [tray test](../../native/screenpipe/.github/scripts/e2e/test-tray.ts) targets `screenpipe-app`; [onboarding](../../native/screenpipe/.github/scripts/e2e/test-onboarding.ts) drives its menus; the [runner](../../native/screenpipe/.github/scripts/e2e/run-all.ts) includes chat/tray suites. Remove or replace shell-specific tests; inspect mixed capture/API tests separately.

[Unified coverage](../../native/screenpipe/coverage/scripts/generate-unified-coverage-report.ts), line 17, reads deleted Tauri coverage. [Coverage instructions](../../native/screenpipe/coverage/README.md), the [core report generator](../../native/screenpipe/coverage/scripts/generate-core-engine-coverage-report.ts), and [CONTRIBUTING](../../native/screenpipe/CONTRIBUTING.md), lines 51/89/128, still assume that app directory. Adapt useful engine coverage and stale product/contributor guidance, preserving license notices.

### Store messages: keep live persistence

[Store errors](../../native/screenpipe/crates/screenpipe-engine/src/cli/store_file.rs), lines 146–152, advise opening the removed app. Replace those recovery instructions. Keep `store.bin`: [CLI login](../../native/screenpipe/crates/screenpipe-engine/src/cli/login.rs), line 98, writes it; [pipe presets](../../native/screenpipe/crates/screenpipe-core/src/pipes/mod.rs), lines 932–975, create/read it; [sync settings](../../native/screenpipe/crates/screenpipe-engine/src/sync_api.rs), lines 1111–1130, consume it. Recount already owns a separate [capture preference](../../apps/desktop/src/recorder/preference-store.ts).

## Prioritized follow-up

- [ ] Replace official `main`/`@latest` installer paths with local/reviewed sources.
- [ ] Remove dead shell variants, origins, tests/report inputs, and stale instructions while retaining engine contracts.
- [ ] Decide notification/focus requirements and adapt needed clients to Recount-owned surfaces.
- [ ] Implement Effect calendar integrations with a thin native boundary as needed; preserve meeting enrichment.
- [ ] Validate changed behavior on hardware; establish Windows native build/runtime evidence separately.

Only documentation was requested; this checklist is not approval to implement it.
