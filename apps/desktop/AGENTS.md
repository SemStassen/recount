# Desktop

One Electron process in the menu bar. It runs the Recorder for its whole life and opens the dashboard window on demand ([ADR-0007](../../docs/adr/0007-separate-capture-intent-from-history-availability.md)). The target is macOS. The Windows build paths stay, but nobody has run them.

| Area | Owns |
| --- | --- |
| [`src/main`](src/main) | Main process: [entry](src/main/index.ts), [lifecycle](src/main/lifecycle.ts) and app menu, [tray](src/main/tray.ts), login item, [dashboard window](src/main/main-window.ts), IPC, paths. [composition.ts](src/main/composition.ts) connects them. |
| [`src/main/recorder`](src/main/recorder) | The Recorder: capture intent, power events, preferences, the Screenpipe adapter |
| [`src/main/work-suggestions`](src/main/work-suggestions) | Local Work Suggestions: generation, the suggestion timeline and its store, the Work Classifier adapter |
| [`src/main/daily-review`](src/main/daily-review) | When suggestions are made and reviewed: the background pass, the reminder, their settings |
| [`src/main/agent-activity`](src/main/agent-activity) | Local coding-agent sessions: opt-in Claude Code and Codex log parsing, Git worktree resolution, local repository mappings and confirmed Spend watermarks |
| [`src/preload`](src/preload) | The dashboard's bridge, in the renderer's isolated context: one `invoke` limited to the contract channels, and signals |
| [`src/renderer`](src/renderer) | Adapts the bridge to app-ui's host contracts |
| [`src/ipc`](src/ipc) | Electron-free IPC contracts shared by all three |

Only code under `src/main` may use Electron's main-process APIs.

## Processes

| Process | Lifetime |
| --- | --- |
| Main | From launch to Quit Recount. Owns the Recorder, tray and windows. |
| Renderer | One per open dashboard window |
| Recording engine | Screenpipe child. Watches the main PID and exits if it stops. |
| Work Classifier | Swift child per Work Suggestions run |

Login launches (`wasOpenedAtLogin` on macOS) start without a window. Cmd+Q is Quit Dashboard and only closes the window. Quit Recount, a Dock or OS quit, and SIGTERM/SIGINT stop capture and Screenpipe, then exit. [index.ts](src/main/index.ts) enters Effect once. The root fiber owns the process and exits after scope cleanup. Electron callbacks run through scoped `FiberSet` runners. Data and the Electron profile are in the OS app-data `Recount` directory. `RECOUNT_DESKTOP_DATA_DIR` overrides it. The capture preference is `recorder-preferences.json` in that directory.

## Recorder

[The Recorder guide](src/main/recorder/AGENTS.md) owns capture transitions, recovery, and the distinction between Enable and Retry.

## Request path

```text
Shared UI → renderer/recorded-activity.ts → renderer/invoke-bridge.ts → preload/main.ts
  → [IPC: ipc/contracts.ts] → main/register-ipc.ts → main/ipc-handlers.ts
  → recorder/recorder.ts → recorder/screenpipe/session.ts → Screenpipe HTTP
```

[ipc/contracts.ts](src/ipc/contracts.ts) declares the payload, success and error schemas of each channel once, with the app-ui host schemas. Requests are objects. Operations without input use `Schema.Void`. The contract owns both ends of the wire ([define-ipc-contract.ts](src/ipc/define-ipc-contract.ts)): `invokeBridge(contract, payload)` encodes to JSON and decodes the reply, and `contract.handle` decodes the payload and encodes the reply. Adapters pass domain values (`DateTime.Utc`, not ISO strings) and never call `Schema.encode` themselves. A new operation is one contract, one handler and one adapter line. The preload needs no change. [register-ipc.ts](src/main/register-ipc.ts) validates the sender. [renderer-request-owner.ts](src/main/renderer-request-owner.ts) cancels reads and generation when the window or document goes away. Capture mutations finish even if the renderer disappears.

- Follow the [failure policy](../../docs/guides/code-conventions.md#failures-and-schemas) for typed errors and defects.
- The returned status carries the actionable reason of a failed capture (`permissionRequired` or `unavailable`).
- Activity summaries expose only app and window metadata, frame counts and active time. Work Suggestion evidence, which includes captured text, stays in the main process.

The [dashboard window](src/main/main-window.ts) is sandboxed with context isolation and no Node integration, denies permission requests and pop-ups, and allows navigation only to the dev server or packaged origin. External links pass [window-security.ts](src/main/window-security.ts). This is a navigation policy, not a full Electron security review.

## Daily review (experimental, macOS)

The Mac changes recorded work into suggested Time Entries. The user reviews them in the calendar. The server gets nothing until the user accepts a suggestion as a Time Entry.

```text
Recorder evidence → preparation → Work Classifier → generation → suggestion timeline (suggestions.json)
       ↑ background pass every 15 min · reminder at the end of the day · Generate in the calendar
                                         → review in the calendar → Time Entries
```

Inference stays in the main process. app-ui owns only the browser-safe [host contract](../../packages/app-ui/src/host/work-suggestions.ts) and the review UI. It has no prompts, model configuration or process protocols. Evidence, including captured text, never leaves the main process. The app does not store it.

[Work Suggestions](src/main/work-suggestions/AGENTS.md) owns generation, incremental runs, stored decisions, retention, and Work Classifier constraints.

### When runs occur

- **Background pass** ([background-pass.ts](src/main/daily-review/background-pass.ts)): every 15 minutes after launch.
  1. It removes expired suggestions.
  2. It finishes the latest earlier day that a pass did not finish, for example because the Mac was asleep.
  3. It brings today up to date.

  The pass runs for the Workspace that is open in the interface. It uses the catalog and the calendar time zone that the interface sent last (`setActiveWorkspace`). The pass runs only when these conditions are true:

  - The app can read history. Recording can be off.
  - The setting is on.
  - [The Mac allows it](src/main/daily-review/background-work-conditions.ts): the Mac is not hot, and Low Power Mode is off. The app reads Low Power Mode from `pmset`.

  If a run is already in progress, the pass stops. The next pass does the remaining work.

- **Reminder** ([review-reminder.ts](src/main/daily-review/review-reminder.ts)): off by default. When it is on, the default time is 17:30 on weekdays. It checks every minute. It skips a day when it is more than one hour late ([schedule](src/main/daily-review/reminder-schedule.ts)). When the reminder is due, it brings today up to date, also when background generation is off. It shows a notification only when pending suggestions exist. A click on the notification opens the window on that day (`reviewDayRequested`).
- **Generate / Regenerate day**: a button in the calendar header, for the day on the screen.

After a run, the main process sends `suggestionsChanged`. Then an open window reads the day again. `daily-review/daily-review.json` holds the settings, the active Workspace and the last reminded day ([store](src/main/daily-review/daily-review-store.ts)). The settings are in Settings › Recorded Activity, under Daily review. Settings, the active Workspace and the requested review day are their own host capability ([daily-review.ts](../../packages/app-ui/src/host/daily-review.ts), `daily-review/*` channels), apart from generating and reviewing suggestions.

### Local files

Each store is one [JSON document](src/main/json-document.ts) stored as `{ version, value }`. The file outlives the build that wrote it. Every build so far writes version 1; the first schema change after a release that an older file cannot decode adds migrations to `makeJsonDocument`. A file from a newer build is a defect, not a reset.

### Review

The calendar shows pending suggestions next to the Time Entries of the day ([app-ui](../../packages/app-ui/src/features/time-entry/work-suggestions)).

- **Accept all** is in the header. It accepts all pending suggestions whose Project and Activity still exist. It creates Time Entries only for the parts that no Time Entry covers. Then it records each decision. If a write fails, that suggestion stays pending. A second accept fills only the remaining parts.
- **A click on a suggestion** opens it as a draft in the editor. If exactly one part is not logged, the draft covers that part. Otherwise, it covers the full suggestion. Save creates that Time Entry and accepts the suggestion. The panel can dismiss the suggestion instead.
- If the user deleted the Project or archived the Activity after generation, the suggestion shows it as unknown. Save then asks for a different one.

## Development and builds

- `vp run dev:all` runs the local stack and desktop ([development](../../docs/guides/development.md#local-stack)). Desktop runs the renderer dev server and Electron, and restarts on main-process changes. Build the engine first with `native:build:screenpipe:dev` ([native build](scripts/screenpipe/AGENTS.md)).
- `vp run @recount/desktop#test` runs the tests. [Test support](../../docs/guides/testing.md#desktop-a-harness-for-failure-conditions) describes the harness. Process tests run under the default time budget. If a test is flaky, record it and fix the harness. Do not raise timeouts or weaken cleanup assertions.
- `vp run @recount/desktop#package:macos` (Apple Silicon, macOS 26 SDK) builds the fork, FFmpeg, classifier and app into an ad-hoc-signed `dist/package/mac-arm64/Recount.app`, fixed to the production API and served at the production web origin so auth cookies stay same-site. It is not a distribution build: copy it out of the checkout, and Quit Recount before replacing it. `smoke:packaged` checks it with capture disabled.

Electron checks macOS Screen Recording consent before Screenpipe starts. Only an explicit Enable or Retry can show the prompt. A background start leaves capture failed and keeps the setting. Ad-hoc builds are signed by code hash, so a replaced app can leave an old permission entry that you must remove. The Screenpipe permission probe gives false positives, so Recount does not use it.

## Before distribution

These requirements remain open. Keep them here until a durable release tracker owns them.

- Developer ID signing, notarization, updates, uninstall, Linux login items, respecting OS-disabled background execution, and a crash-restart supervisor.
- Electron security review: CSP, redirects and subframes, packaging, and IPC.
- Screenpipe hardening: each launch gets a random `SCREENPIPE_API_KEY` sent as a Bearer token and never exposed to the renderer, but Screenpipe stores it in plaintext SQLite, still exempts `/health` and some routes from auth, and its CORS accepts any origin starting with `http://localhost`. Audit those and the recording directory's permissions.
- Verify with the built product: capture after closing the dashboard, Dock icon hiding, login launches, classifier quality and resource use on target hardware.
