---
status: accepted
---

# Separate capture ownership from the dashboard and history availability

Recount Desktop is one Electron process living in the menu bar that owns Screen Capture; the dashboard is a window it opens on demand. Closing the dashboard or crashing its renderer never stops capture, because the time worth recounting happens while people work in other apps.

Isolation comes from processes that already exist: each dashboard window has its own renderer, Screenpipe runs as a child, and the Work Classifier runs as a child per run. A second always-running Electron app was tried and removed: it guarded only against a dashboard main-process crash, at the cost of two singleton locks and profiles, a loopback RPC protocol, cross-process quit flags, and a two-process update handoff. Work that could crash or stall the main process belongs in an Electron utility process. Nothing restarts a crashed main process yet.

- **Lifetime.** A login launch starts in the menu bar without a window; opening Recount again focuses the dashboard through the singleton lock. The dashboard's Cmd+Q (Quit Dashboard) only closes the window. Quit Recount, a Dock or OS quit, and termination signals stop capture, the recording engine and the process, without changing Capture Enabled or the login setting. Updates replace the whole bundle after that one process quits.
- **Ownership.** The Recorder in the main process owns Capture Enabled, permissions, Recorded Activity and Screenpipe recovery. The renderer reaches it only through the preload bridge and IPC; shared UI uses browser-safe host capabilities. Recorded Activity and Capture Enabled belong to the local OS user, not a Recount User, Session or Workspace: signing in or out, switching Workspaces and backend outages never change capture or history access, and nothing is uploaded. Moving observations into Workspace data would need its own explicit policy.
- **Intent versus availability.** Persist the user's choice as `captureEnabled: boolean`, defaulting to disabled; process state never stands in for it. Launch restores the choice and starts capture when enabled and local conditions allow, without the dashboard or backend. Sleep and screen lock stop capture without changing the choice; wake and unlock re-check eligibility, and unavailable intervals are never attributed as observed activity.
- **History.** The recording engine keeps its database and HTTP server running while capture is stopped, so disabling capture leaves history readable and needs no capture permissions. History is unavailable only while its query service is. There is no separate SQLite reader or history process.
- **Recovery.** The Recorder separates process liveness from capture readiness. Unexpected query-service exits recover with a bounded budget regardless of capture intent; capture failures recover only while capture stays enabled and eligible, then surface a visible failure. Intentional shutdown never triggers recovery.

The Screenpipe fork lives as tracked source in `apps/desktop/native/screenpipe/` so native changes, adapters and verification are reviewed together, within the [licensing boundary](../../AGENTS.md#screenpipe-licensing-constraint). Desktop owns its Cargo build and packaging; see the [native build guide](../../apps/desktop/scripts/screenpipe/README.md).
