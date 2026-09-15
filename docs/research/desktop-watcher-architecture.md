# Desktop watcher architecture: packaging, lifetime, and control

Researched 12 September 2026. Scope: desktop automatic activity collectors, particularly Timeular/EARLY and Rize, with Timing, ManicTime, Timely Memory, RescueTime, and ActivityWatch as architectural comparisons. Evidence comes from first-party documentation and public source code. No commercial binaries were installed or runtime-tested. “Unknown” means unverified, not absent. Recommendations below are Recount design judgments, not competitor claims.

## Findings that matter for the design

**A watcher can ship inside the main application's bundle and still run as an independent application.** Timing provides unusually concrete evidence: its scripting documentation identifies `Timing.app/Contents/Library/LoginItems/TimingHelper.app`. Its support documentation treats Timing and Timing Tracker as separately stoppable apps. This is a strong precedent for the arrangement you remember. [Timing scripting reference](https://timingapp.com/help/applescript), [Timing FAQ](https://timingapp.com/help/faq).

But this is not a universal convention. ManicTime documents separate tracker and UI processes; Timely distributes Memory as a separate companion; RescueTime requires its desktop Assistant to remain running; ActivityWatch launches separate processes but deliberately stops its managed modules when its tray controller quits. [ManicTime settings](https://docs.manictime.com/win-client/settings/general), [Timely web-app guide](https://www.timely.com/help/handbook/getting-started/install-timely-web-app-mac/), [RescueTime Assistant](https://help.rescuetime.com/article/413-the-rescuetime-assistant), [ActivityWatch quit implementation](https://github.com/ActivityWatch/aw-qt/blob/master/aw_qt/trayicon.py).

**Timeular/EARLY and Rize's public material does not establish an independently persistent watcher process.** Their background-tracking behavior is not sufficient evidence that tracking survives actual application termination. Product-specific evidence and limitations follow below.

## Four questions that must be kept separate

| Dimension | Alternatives | What it actually determines |
| --- | --- | --- |
| Distribution | One installer/bundle; separate companion installer | Installation and release experience |
| Process isolation | Same process; worker child; independent helper | Failure and memory isolation |
| Lifetime ownership | Window; desktop main process; OS user-session launcher | What can exit without stopping capture |
| Capture authorization | Enabled, paused, signed out, permission denied, outside schedule | Whether an otherwise healthy collector may record |

A separate PID does not establish independent lifetime. Conversely, a closed dashboard does not establish that any process exited. A manual stopwatch can continue as a stored start timestamp without any watcher collecting activity; ManicTime explicitly exposes stopwatch persistence separately from its process settings. [ManicTime settings](https://docs.manictime.com/win-client/settings/general).

## Product comparison

| Product | Packaging and process evidence | Dashboard closed / UI absent | Actual Quit |
| --- | --- | --- | --- |
| Timeular / EARLY | Automatic tracking configured inside its desktop app; exact helper topology unknown | Background collection documented; exact close-button behavior unverified | Watcher survival unverified |
| Rize | Menu-bar/system-tray desktop app; exact watcher topology unknown | Dashboard need not remain visible | No verified independent helper survival; docs require desktop app running |
| Timing, macOS | Nested `TimingHelper.app` inside main bundle; branded Timing Tracker | Separately running tracker supports independent UI lifetime | Main app and tracker have separate shutdown controls; quitting tracker suspends collection |
| ManicTime, Windows | `ManicTime.exe` tracker plus `ManicTimeClient.exe` UI; optional third crash monitor | UI process can actually unload while tracker remains | Closing UI differs from stopping ManicTime; do not infer watcher survives tracker exit |
| Timely + Memory | Separately installed Memory companion alongside browser/PWA interface | Interface lifetime independent of Memory | Memory must run; quitting the interface does not constitute quitting Memory |
| RescueTime | Desktop Assistant plus website reports; internal topology unspecified | Reports can close while Assistant runs | Quit closes Assistant; it must be relaunched for tracking |
| ActivityWatch | Bundled server, watcher executables, tray manager, and browser UI | Browser dashboard can close independently | Tray Quit calls `stop_all()` on managed modules |

Sources and qualifications for each row are in the following sections. Windows-specific ManicTime evidence must not be generalized to its other clients. Source-code links to ActivityWatch `master` describe the reviewed source, not a guarantee about every released installer.

### Timeular / EARLY and Rize

**EARLY:** automatic app context is enabled inside desktop settings, with Accessibility permission on macOS. It offers exclusions and disabling, stores automatic context encrypted locally, and lets users convert context into time entries. This documents an integrated product setup, not the collector's process tree. [Automatic Tracking](https://support.early.app/en/articles/7257317-automatic-tracking).

Its product page describes opening the app in the morning and returning later to reconstruct the day. Its changelog supplies firmer historical details: hidden launch on macOS was fixed in v6.6.2, the close-window shortcut in v6.6.6, and menu-bar and update-restart issues in v6.8.4. Those establish background UI features, but not survival of explicit Quit. [Product description](https://early.app/automated-time-tracking/), [Changelog](https://early.app/changelog/).

EARLY's offline documentation covers creating/tracking time entries and subsequent synchronization, with only Calendar available offline. It does not specify an automatic collector's offline-start or authentication contract. Also, a hardware-triggered timer continuing after Bluetooth disconnect is not evidence of independent desktop observation. [Offline tracking](https://support.early.app/en/articles/4120155-offline-tracking), [Hardware Tracker setup](https://support.early.app/first-steps/get-started-with-the-tracker).

**Rize:** the official product page advertises a menu-bar app with login launch on macOS and a tray app with startup launch on Windows. Setup installs the desktop app and requests permissions; it does not describe a separately installed watcher. MCP troubleshooting says intervals when the desktop app was not running have no captured activity to cluster. This requires a resident desktop component, while leaving its internal process arrangement unspecified. [Product page](https://rize.io/features/automatic-time-tracking), [Setup](https://docs.rize.io/getting-started/first-time-setup), [MCP troubleshooting](https://docs.rize.io/mcp).

The power control pauses capture; schedules govern automatic tracking, and disabling all schedule days means a manual pause requires manual resumption. The demo FAQ describes a five-minute input-idle threshold with meeting exceptions. Neither mechanism requires the process to exit. [Tracking overview](https://docs.rize.io/automatic-tracking/tracking-overview), [Demo FAQ](https://rize.io/demo/faq).

Current marketing promises offline capture with later sync, but does not specify durability bounds or offline cold starts. Release v3.0.45 instructs users to restart or check for updates, without promising uninterrupted collection. [Buyer guide](https://rize.io/how-to-choose-time-tracking-software), [Release notes](https://rize.io/changelog/v3-0-45-update).

**Capture scope qualification:** an August 31, 2026 Rize article introduces optional Screen Text, disabled by default and requiring organization, administrator, and user enablement. That qualifies the older/general tracking documentation's categorical metadata-only description. Do not copy a blanket “Rize never reads content” claim into Recount's design assumptions. The new article also places exclusion and metadata filtering on the desktop before upload. [What Rize tracks](https://www.rize.io/blog/what-rize-tracks-and-what-it-never-sees).

For both products, exact executables, parentage, IPC, OS service registration, restart policy, and capture survival after force-kill remain unverified. Also see the earlier [capture lifecycle investigation](early-rize-capture-lifecycle.md), which distinguishes automatic observations from time entries; the Screen Text qualification above updates its earlier scope finding.

### Timing: a bundled helper with a distinct lifetime

The nested helper path proves bundling without a second installer. The FAQ separately names the tracker, allows starting it from the main app, and describes launch-at-login and pausing. Accessibility setup targets `TimingHelper`. Together these establish a separate helper application, rather than merely a hidden dashboard. [Scripting reference](https://timingapp.com/help/applescript), [FAQ](https://timingapp.com/help/faq).

Historical release notes add useful lifecycle evidence: version 2021.3.2 schedules synchronization after the main app quits; version 2018.4 tells users to quit the tracker to suspend collection for longer. These corroborate independent lifetime, but are historical evidence rather than a runtime test of the current build. The notes also distinguish running timers from automatic observations. [Timing release notes](https://timingapp.com/changes).

### ManicTime: separate UI, tracker, and optional recovery monitor

The Windows settings document two named processes. Closing the main window can either leave `ManicTimeClient.exe` resident for faster reopening or unload it to save memory. “Always run minimized” starts only the tracker. An optional `ManicTimeProcessMonitor.exe` restarts ManicTime after crashes. This is direct documentation of both process separation and explicit supervision. [General settings](https://docs.manictime.com/win-client/settings/general).

Capture policy remains another layer: users can restrict recording by schedule, app, website, or document. [Tracking controls](https://docs.manictime.com/win-client/tracking).

### Timely: a separately distributed capture companion

Timely explicitly distinguishes its web-app interface from the separate Memory background app. Its Mac guide supplies a dedicated DMG installation, separate account connection, menu-bar controls, timed pause, schedules, launch-on-startup, automatic updates, and an uninstall sequence of logout, Quit, and removal. The Memory icon is the indicator that the collector is operational. This supports a separate companion model; it does not establish Memory's internal subprocess structure or survival after Memory itself quits. [Interface versus Memory](https://www.timely.com/help/handbook/getting-started/install-timely-web-app-mac/), [Memory for Mac](https://www.timely.com/help/handbook/autosheet/memory-for-mac/).

### RescueTime: the desktop assistant is the required resident component

Its help explicitly requires the menu-bar/tray Assistant to run for tracking. Reports open on the website. The pause control records nothing during the pause, and Quit closes the app, requiring manual relaunch. This supports background operation without an open reporting UI, but not survival of desktop-app Quit. [Assistant documentation](https://help.rescuetime.com/article/413-the-rescuetime-assistant).

### ActivityWatch: separate processes with coordinated shutdown

`aw-server` stores observations and serves the browser UI; watchers collect data; `aw-qt` manages them. The packaged installation starts the server and default watchers through the tray app. Thus closing the browser interface has no ownership relationship to collector shutdown. [Architecture](https://docs.activitywatch.net/en/latest/architecture.html), [Getting started](https://docs.activitywatch.net/en/latest/getting-started.html).

The source supplies the counterexample to “separate means survives Quit”: the tray's Quit action calls `manager.stop_all()`. The manager distinguishes an externally managed server, which it avoids stopping, from processes it started. [Tray lifecycle](https://github.com/ActivityWatch/aw-qt/blob/master/aw_qt/trayicon.py), [Process manager](https://github.com/ActivityWatch/aw-qt/blob/master/aw_qt/manager.py).

Its FAQ documents limited failure isolation: a crashed watcher stops updating its bucket; clients using heartbeat queues can buffer while the server is unavailable. That statement does not guarantee persistence of the queue through every client crash. [Failure behavior](https://docs.activitywatch.net/en/latest/faq.html).

## Platform rules and practical constraints

### macOS: bundled does not mean tied to the UI process

On macOS 13+, `SMAppService` registers bundled LoginItems, LaunchAgents, and LaunchDaemons. Apple's documented layout includes `Contents/Library/LoginItems/Helper.app` and bundled launch plists. A LoginItem starts on registration and subsequent logins; LaunchAgent registration is per user; a LaunchDaemon requires administrator approval. Registration and authorization status must be checked. [SMAppService](https://developer.apple.com/documentation/ServiceManagement/SMAppService), [Helper migration/layout guide](https://developer.apple.com/documentation/servicemanagement/updating-helper-executables-from-earlier-versions-of-macos), [Registration behavior](<https://developer.apple.com/documentation/servicemanagement/smappservice/register()>).

Use the logged-in user's GUI session for a screen/window watcher. Apple DTS specifically places ScreenCaptureKit work in an agent, while separating any global daemon work through IPC. Surviving UI exit is not a reason to run screen capture as root. A menu-bar LoginItem is an option when the helper supplies ongoing controls; a LaunchAgent is an option when OS supervision is central. Those are design options, not statements about which API competitors use. [Apple DTS on capture agents](https://developer.apple.com/forums/thread/814152).

OS supervision can relaunch processes, but explicit stop and crash recovery still need distinct policies. `KeepAlive` is a launch/relaunch mechanism, not capture authorization. The older launchd guide explains its semantics; use current SMAppService documentation for registration. [Apple launchd guide](https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/CreatingLaunchdJobs.html).

### Permissions and distribution

Background-execution approval does not grant capture access. Do not assume the UI's Screen Recording, Accessibility, or Apple Events grants automatically transfer to every bundled helper. Apple's discussion of responsible-code attribution shows that helper attribution can be subtle, but concerns Files and Folders specifically; it is not a universal TCC inheritance contract. Test the actual signed executable and launch path for every capture API. [Apple DTS on responsibility attribution](https://developer.apple.com/forums/thread/125438).

Choose a distribution channel early. Mac App Store distribution requires App Sandbox; Apple's sandbox documentation lists assistive Accessibility APIs and Apple Events to arbitrary applications as incompatible activities. An embedded tool does not bypass the containing app's sandbox. This is a constraint on capture techniques, not a claim that all screen capture is impossible in sandboxed apps. [App Sandbox](https://developer.apple.com/documentation/security/app-sandbox), [Sandbox constraints](https://developer.apple.com/documentation/security/protecting-user-data-with-app-sandbox).

Sign nested code inside out and give executables the identities and entitlements they need. Updating independently running helpers also needs coordination: Apple warns against modifying signed executables in place. Use a correct signed-software replacement flow and validate the helper after the update. [Distribution signing](https://developer.apple.com/documentation/xcode/creating-distribution-signed-code-for-the-mac/), [Updating Mac software](https://developer.apple.com/documentation/security/updating-mac-software).

### Electron and Windows

Electron supports keeping main alive after `window-all-closed`; explicit Quit has different lifecycle events. Windows shutdown, restart, or logout may bypass `before-quit` and `will-quit`, so normal app-quit cleanup alone is insufficient evidence of OS-session handling. [Electron app lifecycle](https://www.electronjs.org/docs/latest/api/app).

`utilityProcess` provides a separate child process with Node integration and message ports. That is not an OS login or restart service, and the reviewed API does not establish independent survival of main-process exit. Node's detached-child options can decouple parent lifetime, but do not supply installation, supervision, discovery, upgrade coordination, or uninstall behavior. An orphaned child is not a complete helper architecture. [Electron utilityProcess](https://www.electronjs.org/docs/latest/api/utility-process), [Node detached children](https://nodejs.org/api/child_process.html#optionsdetached).

Windows services run in session 0 and cannot directly interact with the user's desktop. Microsoft's prescribed arrangement for interactive work is a process in the user's session, communicating with a service if one is needed. Secure that IPC. For a consumer watcher, start with a user-session process; add a machine service only for a separate justified requirement. [Interactive services](https://learn.microsoft.com/en-us/windows/win32/services/interactive-services).

Windows login startup is not guaranteed immediate execution or crash supervision. `Run` entries may be delayed; packaged StartupTask distinguishes user-disabled and policy-disabled states, and an app cannot silently override user disablement. [Run/RunOnce](https://learn.microsoft.com/en-us/windows/win32/setupapi/run-and-runonce-registry-keys), [StartupTask states](https://learn.microsoft.com/en-us/uwp/api/windows.applicationmodel.startuptaskstate?view=winrt-26100).

Linux-specific service packaging was outside this platform deep dive. Cross-platform capture API support must be evaluated separately from process lifetime; ActivityWatch's documentation, for example, identifies active-window limitations under Wayland. [ActivityWatch platform caveats](https://docs.activitywatch.net/en/latest/faq.html).

## Recount's current position

The current working-tree [application lifecycle](../../apps/desktop/src/application.ts) keeps Electron alive after all windows close on macOS, but calls `app.quit()` on other platforms. Explicit Quit disposes the observation controller. The [desktop README](../../apps/desktop/README.md) describes a capture-session scope that owns Screenpipe and terminates it on session closure. These are code observations, not fresh runtime-test results.

The existing ADR describes a different quit policy. At the user's direction, it is **not a constraint or basis for the recommendation below**. The current code is implementation context only. The pinned Screenpipe integration also couples historical queries and capture to one executable; a change in process ownership alone does not solve paused history access.

## Recommended design choice

**Recommendation: distribute one product containing an independently running, OS-launched user-session tracker and an on-demand Electron dashboard.** The tracker owns capture and its lifecycle; Electron connects as a client. Closing or quitting the dashboard should leave tracking running, including when the entire Electron process exits. A dashboard crash should not take down the tracker. Keep a small menu-bar/tray control surface available independently of Electron.

This borrows Timing's bundled-helper model and ManicTime's unloadable UI. Timely's separate Memory companion reinforces that capture can be independent of the reporting interface, although Recount need not adopt its separate installation. These are the clearest documented precedents for the architecture; Rize and EARLY do not disclose enough to claim they implement it. [Timing helper packaging](https://timingapp.com/help/applescript), [ManicTime process separation](https://docs.manictime.com/win-client/settings/general), [Timely interface separation](https://www.timely.com/help/handbook/getting-started/install-timely-web-app-mac/).

The reason to choose this model is the product's automatic capture promise: reviewing or editing time should not be necessary to keep collecting it. Independent ownership also allows the Electron UI to release its memory while idle. This is an architectural benefit, not a measured memory saving or a guarantee of uninterrupted capture. The cost is a real helper lifecycle: IPC, permissions, login registration, recovery, and coordinated updates.

Use explicit controls: the dashboard offers **Quit Dashboard**, and the tracker menu offers **Pause Tracking** and **Quit Recount Completely**. The latter stops the tracker and its owned processes, cancels retries, and closes any dashboard. Explain once that tracking continues when the dashboard quits. Do not silently repurpose a generic Quit action whose target is unclear. Exact labels and whole-product shutdown semantics are recommendations, not a claim that every competitor uses them.

```mermaid
flowchart LR
  UI[Dashboard UI] -->|commands and status| Owner[Resident capture owner]
  Owner -->|starts and stops| Collector[Native collector]
  Collector --> Store[Local observation storage]
  Owner -->|history queries| Store
  Login[OS login mechanism] --> Owner
```

This diagram is a proposed responsibility split, not an assertion that the current pinned Screenpipe executable exposes independent capture and history APIs. The recommended owner is a user-session helper; Electron connects as a client. The helper can own the native collector as a child without requiring that collector itself to become an OS service.

## The lifecycle contract to specify before implementation

The following are proposed product rules derived from the comparison and the recommended architecture. Competitor documentation does not establish all of these edge cases; these are design choices rather than inherited ADR requirements.

| Event | Recommended result |
| --- | --- |
| Close dashboard | Capture continues; resident status remains available |
| Reopen dashboard | Connect to the existing owner; do not create a second collector |
| Pause capture | Stop new observation collection; preserve history access and account checks |
| Quit dashboard / Electron exits or crashes | Tracker continues independently; reopening reconnects to it |
| Quit Recount Completely, from tracker menu | Stop capture, owned processes, dashboard, and pending recovery; do not let crash supervision immediately undo this action |
| Collector crash | Bounded retries while capture remains authorized; surface exhausted recovery |
| Owner crash | Recover only under an explicitly chosen ownership/supervision policy; never mistake a deliberate stop for failure |
| OS login | Launch owner if enabled in OS settings; establish authentication before recording |
| Sleep, lock, logout | Close or suspend the active observation interval; do not count unavailable time as observed activity |
| Wake / unlock | Re-evaluate permissions, authentication and capture intent; begin a new interval |
| Sign-out / confirmed auth invalidation | Stop capture, queries, and pending retries; preserve Capture Preference |
| Temporary network loss | Do not equate it with sign-out; define local retention and eventual delivery separately |
| Permission revoked | Stop the affected capture capability and expose a recoverable state |
| Update / uninstall | Coordinate all owned processes; prevent old helpers from relaunching during replacement or removal |

Do not encode all of this in a single `enabled` boolean. Keep persisted intent separate from actual status and inhibition reasons. Useful observable states include starting, recording, paused, permission-required, signed-out, recovering, and failed. A running process can be paused; an enabled preference can coexist with a failed process.

The owner should serialize start/stop transitions, reject duplicate ownership, identify the current process generation, and distinguish process liveness from capture readiness. Report the last successful observation time as well as whether the process exists. Protect local commands and history reads with authenticated IPC or equivalent OS access controls; a loopback address alone is not an authorization policy.

For updates, specify a version handshake and one upgrade coordinator. Quiesce capture, flush bounded work, stop the old owner/collector, replace signed components, and resume only if intent and authorization still allow it. A brief explicit capture gap is preferable to duplicate collectors or incompatible database writers. Define timeout and rollback behavior before relying on unattended upgrades.

Move preference, capture authorization, recovery policy, and collection readiness into the independent owner. Keeping those decisions only in React or Electron's disappearing UI process defeats the separation. Observation storage and any upload queue are distinct from an optimistic runtime for editing application records; process separation alone does not require the latter.

## Validation needed before committing to a process model

Run these against a packaged, signed build—not only development processes:

1. Close every window; then separately Quit, kill the UI, and kill the collector. Check process identity and new observation timestamps after each action.
2. Pause, restart, and log in again. Verify preference restoration and that paused intervals contain no newly captured content.
3. Disable background startup in OS settings; reboot/login. Confirm the UI shows the real OS state and does not silently undo the choice.
4. Revoke capture permissions while running; restore them. Check the exact helper identity shown by the OS.
5. Test sleep, screen lock, fast user switching, clock changes, and wake. Confirm no stale activity interval crosses the gap.
6. Sign out during capture or recovery; simulate network loss separately. Confirm no retry bypasses authorization.
7. Open the app twice and race login launch with manual launch. Confirm one collector and one storage owner.
8. Update with the dashboard closed and capture active; uninstall with the helper active. Check for old-version processes and unwanted relaunches.

For strict competitor parity, these same experiments are needed on specified Timeular/EARLY and Rize versions. Public documentation does not settle their precise process trees, force-kill behavior, helper restart policy, or update choreography.

No application code or accepted ADR was changed by this investigation. Screenpipe remains constrained to MIT revision `892199f742e46d0c5d9e8c06687b35ca7c2b6547`; no later code was inspected or imported for this report.
