---
status: accepted
---

# Separate capture ownership from the dashboard and history availability

Ship one desktop product containing an independently running background tracker and an on-demand Electron dashboard. The tracker runs in the local OS user's session and owns Screen Capture independently of the dashboard. Closing, quitting, or crashing the dashboard must not stop capture. This follows the bundled helper and separate UI patterns documented by Timing and ManicTime: automatic collection should not depend on keeping the reporting application running. See the [desktop watcher research](../research/desktop-watcher-architecture.md).

The OS launches the tracker at login when startup is enabled. The tracker owns the Capture Preference, capture authorization, permissions, access to Recorded Activity, and recovery of its Screenpipe process. The dashboard connects to the existing tracker through authenticated local IPC; opening another window or launching the dashboard again must not create another collector. Shared interface code accesses these operations through browser-safe host capabilities rather than depending on Electron or OS APIs.

The tracker provides a menu-bar or system-tray control surface independently of Electron, showing capture status and offering Open Dashboard, Pause Tracking, and Quit Recount Completely. The dashboard's quit action is labeled Quit Dashboard and makes continued background tracking clear. Quit Recount Completely stops capture, the owned processes, and any open dashboard, and cancels pending recovery. Supervision must not immediately restart a deliberately stopped tracker. Quitting does not reset the Capture Preference or disable the user's login-startup setting.

Pausing Screen Capture must leave Recorded Activity available for review. Remember the explicit Capture Preference across application launches: resume capture when enabled and remain paused otherwise. Process availability is separate from that preference; it must not be used as its persisted representation.

The Capture Preference belongs to the local OS user on this device, independently of the selected Workspace. Fully signing out stops the owned Screenpipe process and cancels outstanding queries and capture recovery, while preserving the Capture Preference. The tracker may remain available to show signed-out status and accept a later sign-in. Successful sign-in restores capture when that preference is enabled. Both capture and access to Recorded Activity require sign-in.

Confirmed authentication expiry or invalidation stops capture. A temporary network failure alone is not sign-out. On a fresh tracker launch, establish authentication before starting capture; opening the dashboard is not a prerequisite for authorized background capture. Resume after sleep or unlock only after re-evaluating capture eligibility, and do not attribute unavailable intervals as observed activity.

The tracker owns its Screenpipe process and distinguishes process liveness from capture readiness. Unexpected collector exits trigger a bounded number of automatic recovery attempts while capture remains authorized, followed by a visible failure if recovery is exhausted. A crash does not reset the Capture Preference. Tracker supervision must distinguish unexpected failure from intentional shutdown. Retry timing, tracker restart policy, and the platform-specific login/supervision mechanism remain implementation decisions.

Independent lifetime requires coordinated updates and uninstall. Use one update coordinator to quiesce capture, stop the old tracker and collector, replace the bundled components, and resume only when preference and authorization permit. Prevent duplicate collectors and incompatible running versions. Explicit uninstall stops owned processes and removes startup registration. Respect background execution disabled through OS settings. This accepts additional IPC, permission, supervision, and update work so the Electron dashboard can exit independently.

The current integration ties capture and historical queries to one CLI process, so terminating that process alone cannot implement pause semantics. Prefer the existing executable from the approved revision without modifying native code; no newer Screenpipe revision is authorized. The mechanism for preserving query availability remains undecided. This accepts additional lifecycle work to preserve access to past activity while collection is paused.
