# Desktop

One Electron process in the menu bar that runs the Recorder for its whole life and opens the dashboard window on demand ([ADR-0007](../../docs/adr/0007-separate-capture-intent-from-history-availability.md)). macOS is the target; Windows build paths are kept but have never been run.

| Area | Owns |
| --- | --- |
| [`src/main`](src/main) | Main process: [entry](src/main/index.ts), [lifecycle](src/main/lifecycle.ts) and app menu, [tray](src/main/tray.ts), login item, [dashboard window](src/main/main-window.ts), IPC, paths; [composition.ts](src/main/composition.ts) wires it |
| [`src/main/recorder`](src/main/recorder) | The Recorder: capture intent, power events, preferences, the Screenpipe adapter |
| [`src/main/work-suggestions`](src/main/work-suggestions) | Local Work Suggestions: generation, the suggestion timeline and its store, the Work Classifier adapter |
| [`src/main/daily-review`](src/main/daily-review) | When suggestions are made and reviewed: the background pass, the reminder, their settings |
| [`src/preload`](src/preload) | The dashboard's narrow bridge, in the renderer's isolated context |
| [`src/renderer`](src/renderer) | Adapts the bridge to app-ui's host contracts |
| [`src/ipc`](src/ipc) | Electron-free IPC contracts shared by all three |

Only code under `src/main` may use Electron's main-process APIs.

## Processes

| Process | Lifetime |
| --- | --- |
| Main | Launch to Quit Recount; owns the Recorder, tray and windows |
| Renderer | One per open dashboard window |
| Recording engine | Screenpipe child; watches the main PID and exits if it dies |
| Work Classifier | Swift child per Work Suggestions run |

Login launches (`wasOpenedAtLogin` on macOS) start without a window. Cmd+Q is Quit Dashboard and only closes the window; Quit Recount, a Dock or OS quit, and SIGTERM/SIGINT stop capture and Screenpipe, then exit. [index.ts](src/main/index.ts) enters Effect once; the root fiber owns the process and exits after scope cleanup, and Electron callbacks run through scoped `FiberSet` runners. Data and the Electron profile live in the OS app-data `Recount` directory (`RECOUNT_DESKTOP_DATA_DIR` overrides it); the capture preference is `recorder-preferences.json` there.

## Recorder

Start at [recorder.ts](src/main/recorder/recorder.ts). It separates what the user wants (`captureEnabled`) from what the machine is doing (sleep, lock, engine state). One state lock serializes transitions so disable, wake and recovery cannot each decide to restart capture; consent, readiness waits, child termination and query results happen outside it, so slow history reads never block pause or shutdown. A separate intent lock serializes preference writes.

- **Enable** saves `true` before starting; **disable** stops capture before saving, so a disk failure cannot leave capture running.
- Each acquisition attempt has a scope owning its child and queries; stale attempts cannot publish readiness, and replacements wait for the old cleanup.
- Transient engine failures get three automatic retries (1, 2 and 3 seconds apart); missing helpers, configuration errors and denied consent need a manual retry. Engine defects end the Recorder root after cleanup.
- Sleep and lock stop capture; capture resumes only when both are cleared.

`setCaptureEnabled(true)` and `retryCapture` differ:

| Situation | Enable capture | Retry capture |
| --- | --- | --- |
| Saved preference | Saves `true` first; a storage failure prevents starting | Untouched |
| Capture disabled | Enables, then starts when eligible | Stays disabled; may recover the history service |
| History service failed | Does not restart the engine | Requests a fresh engine attempt, even while disabled |

Both reset the recovery budget and can return `capture: { phase: "starting" }`: success means startup began, so callers read the returned status. Retry never enables capture, and never depends on preference storage.

## Request path

```text
Shared UI → renderer/recorded-activity.ts → preload/main.ts
  → [IPC: ipc/contracts.ts] → main/register-ipc.ts → main/ipc-handlers.ts
  → recorder/recorder.ts → recorder/screenpipe/session.ts → Screenpipe HTTP
```

[ipc/contracts.ts](src/ipc/contracts.ts) declares each channel's payload, success and error schemas once, reusing app-ui host schemas; requests are objects, and no-input operations use `Schema.Void`. [register-ipc.ts](src/main/register-ipc.ts) validates the sender. [renderer-request-owner.ts](src/main/renderer-request-owner.ts) cancels reads and generation when the window or document goes away; capture mutations finish even if the renderer disappears. Only failures the interface explains are typed (Work Suggestion reasons such as `appleIntelligenceOff`); anything else dies and the interface shows a generic retry. A failed capture's actionable reason (`permissionRequired` or `unavailable`) travels in the returned status. Activity summaries expose only app/window metadata, frame counts and active time; Work Suggestion evidence, including captured text, stays in the main process.

The [dashboard window](src/main/main-window.ts) is sandboxed with context isolation and no Node integration, denies permission requests and pop-ups, and allows navigation only to the dev server or packaged origin. External links pass [window-security.ts](src/main/window-security.ts). This is a navigation policy, not a full Electron security review.

## Daily review (experimental, macOS)

Recorded work becomes suggested Time Entries, made on this Mac and reviewed in the calendar. Nothing reaches the server until a suggestion is accepted, as a Time Entry.

```text
Recorder evidence → preparation → Work Classifier → generation → suggestion timeline (suggestions.json)
       ↑ background pass every 15 min · reminder at the end of the day · Generate in the calendar
                                         → review in the calendar → Time Entries
```

| Folder | Owns |
| --- | --- |
| [`recorder`](src/main/recorder) | Capture and history reads; knows nothing of suggestions |
| [`work-suggestions`](src/main/work-suggestions) | Turning evidence into suggestions and storing them and their decisions |
| [`daily-review`](src/main/daily-review) | When that happens: the background pass, its conditions, the reminder, their settings |

Inference stays in the main process: app-ui owns only the browser-safe [host contract](../../packages/app-ui/src/host/work-suggestions.ts) and the review UI, never prompts, model configuration or process protocols. Evidence, including captured text, never leaves the main process and is not stored.

### Generating

A run reads chronological evidence from the Recorder (never a renderer channel; it never enables capture). The read pages OCR `/search` and fails rather than return partial evidence on pagination drift or past a 250 MB budget. [Preparation](src/main/work-suggestions/work-suggestion-preparation.ts) cuts focused activity into candidate blocks; its limits are provisional. Ambiguous moments, such as two focused contexts at once, are never classified. [Generation](src/main/work-suggestions/work-suggestion-generation.ts) classifies each block against the Workspace's Projects and in-use Activities, validates the answer, and merges neighbouring blocks of the same work. A block the classifier fails on names nothing. A run that classifies nothing fails with the classifier's reason, so nothing is stored and the next run tries again. A run without recorded work starts no classifier. The classifier is replaceable at the workflow's injected `acquireClassifier`.

[work-suggestion-host.ts](src/main/work-suggestions/work-suggestion-host.ts) runs one generation at a time (another request fails as `busy`), reports progress, and cancels on request, admitting the next run only after the old one cleaned up.

### The suggestion timeline

[The timeline](src/main/work-suggestions/work-suggestion-timeline.ts) holds each Workspace's suggestions, their decisions and the time runs have covered, by instant, in `daily-review/suggestions.json` in the data directory. Every write goes through [one serialized store](src/main/work-suggestions/work-suggestion-store.ts). A day in any time zone is a range over it, so a change of zone keeps every decision. Suggestions are removed 14 days after they end, matching local history retention.

Runs are incremental: each day shown knows how far its suggestions are final (`through`), and a run adds what finished since. Two things wait for the next run: the suggestion still in progress, and the run's last minute, where work too short to be a block may have started. Decisions are settled time. Regenerating a day replaces only pending suggestions and offers only the time no decision covers. Suggestions under 10 minutes are left out.

### When it runs

- **Background pass** ([background-pass.ts](src/main/daily-review/background-pass.ts)), every 15 minutes from launch. It removes expired suggestions, finishes the latest earlier day a pass left unfinished (the Mac slept, the app quit), then brings today up to date. It runs for the Workspace open in the interface, with the catalog and calendar zone the interface last handed over (`setActiveWorkspace`). It runs only while history can be read (also with recording off), the setting is on, and [the Mac allows it](src/main/daily-review/background-work-conditions.ts): not while it runs hot or Low Power Mode is on (read from `pmset`). A pass that finds a run underway leaves the rest to the next pass.
- **Reminder** ([review-reminder.ts](src/main/daily-review/review-reminder.ts)), off by default; 17:30 on weekdays when on. It checks every minute and skips a day more than an hour late ([schedule](src/main/daily-review/reminder-schedule.ts)). When due, it brings today up to date, even with background generation off, and notifies only when suggestions are pending. Clicking it opens the window on that day (`dayToOpen`).
- **Generate / Regenerate day** in the calendar header, for the day shown.

After a run, main signals `dayChanged` so an open window re-reads the day. Settings, the active Workspace and the last reminded day are in `daily-review/daily-review.json` ([store](src/main/daily-review/daily-review-store.ts)). Settings › Recorder shows the two settings under Daily review.

### Reviewing

The calendar shows pending suggestions beside the day's Time Entries ([app-ui](../../packages/app-ui/src/features/time-tracking/work-suggestions)).

- **Accept all** in the header takes every pending suggestion whose Project and Activity still exist. It creates Time Entries only for the parts no Time Entry covers yet, then records each decision. A failed write leaves that suggestion pending, and accepting again fills only the rest.
- **Clicking a suggestion** opens it as an editor draft, on its one unlogged part if exactly one is left, otherwise on the whole suggestion. Saving creates that Time Entry and accepts the suggestion; the panel can dismiss it instead.
- A Project deleted or an Activity archived since generation shows as unknown, and saving asks for another.

### The Work Classifier

[The Swift classifier](native/work-classifier.swift) uses only Apple's on-device `SystemLanguageModel.default`, one process per run and a fresh session per block, with UTF-8 byte budgets inside the 4,096-token context; oversized requests fail rather than truncate. It returns `appleIntelligenceOff`, `modelNotReady` or `unavailable` when the model cannot run. Build it with `native:build:classifier` (Xcode, macOS 26 SDK); the app works without it.

## Development and builds

- `vp run @recount/desktop#dev` runs the renderer dev server and Electron, restarting on main-process changes. Build the engine first with `native:build:screenpipe:dev` ([native build](scripts/screenpipe/README.md)).
- Set `VITE_BACKEND_URL` for local development ([development](../../docs/guides/development.md#local-stack)).
- `vp run @recount/desktop#test` runs the tests; real capture needs `RUN_SCREENPIPE_SMOKE=1`. [Test support](../../docs/guides/testing.md#desktop-a-harness-for-failure-conditions) describes the harness. Process tests run under the default time budget: record a flake and fix the harness rather than raising timeouts or weakening cleanup assertions.
- `vp run @recount/desktop#package:macos` (Apple Silicon, macOS 26 SDK) builds the fork, FFmpeg, classifier and app into an ad-hoc-signed `dist/package/mac-arm64/Recount.app`, fixed to the production API and served at the production web origin so auth cookies stay same-site. It is not a distribution build: copy it out of the checkout, and Quit Recount before replacing it. `smoke:packaged` checks it with capture disabled.

macOS Screen Recording consent is checked through Electron before Screenpipe starts. Only explicit Enable or Retry may prompt; background starts leave capture failed with the setting preserved. Ad-hoc builds are signed by code hash, so a replaced app can leave a stale permission entry to remove. Screenpipe's own permission probe gives false positives and is not used.

## Before distribution

- Developer ID signing, notarization, updates, uninstall, Linux login items, respecting OS-disabled background execution, and a crash-restart supervisor.
- Electron security review: CSP, redirects and subframes, packaging, and IPC.
- Screenpipe hardening: each launch gets a random `SCREENPIPE_API_KEY` sent as a Bearer token and never exposed to the renderer, but Screenpipe stores it in plaintext SQLite, still exempts `/health` and some routes from auth, and its CORS accepts any origin starting with `http://localhost`. Audit those and the recording directory's permissions.
- Verify with the built product: capture after closing the dashboard, Dock icon hiding, login launches, classifier quality and resource use on target hardware.
