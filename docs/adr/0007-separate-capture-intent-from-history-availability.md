---
status: accepted
---

# Separate capture ownership from the dashboard and history availability

Recount Desktop is one Electron process that lives in the menu bar and owns Screen Capture. The dashboard is a window that the process opens on demand. If the dashboard closes or its renderer crashes, capture continues. The time worth recounting happens while people work in other apps.

Isolation comes from processes that already exist:

- Each dashboard window has its own renderer.
- Screenpipe runs as a child process.
- The Work Classifier runs as a child process for each run.

We tried a second Electron app that always runs, and removed it. It gave protection only against a crash of the dashboard main process. Its cost was two singleton locks and two profiles, a loopback RPC protocol, quit flags across processes, and an update handoff between two processes. Put work that can crash or stall the main process in an Electron utility process. Nothing restarts a crashed main process yet.

- **Lifetime.** A login launch starts in the menu bar without a window. If the user opens Recount again, the singleton lock focuses the dashboard. In the dashboard, Cmd+Q (Quit Dashboard) only closes the window. Quit Recount, a Dock or OS quit, and termination signals stop capture, the recording engine and the process. They do not change Capture Enabled or the login setting. An update replaces the whole bundle after that one process quits.
- **Ownership.** The Recorder in the main process owns Capture Enabled, permissions, Recorded Activity and Screenpipe recovery. The renderer gets access to it only through the preload bridge and IPC. Shared UI uses browser-safe host capabilities. Recorded Activity and Capture Enabled belong to the local OS user, not to a Recount User, Session or Workspace. Sign-in, sign-out, a Workspace change and a backend outage do not change capture or history access. Nothing is uploaded. To move observations into Workspace data, a separate explicit policy is necessary.
- **Intent versus availability.** Persist the user's choice as `isCaptureEnabled: boolean`. The default is disabled. Process state does not replace the choice. On launch, Recount restores the choice. It starts capture if capture is enabled and local conditions permit it. This does not need the dashboard or the backend. Sleep and screen lock stop capture, but do not change the choice. Wake and unlock check eligibility again. Recount does not show unavailable intervals as observed activity.
- **History.** The recording engine keeps its database and HTTP server running while capture is stopped. Thus history stays readable when capture is disabled, and it needs no capture permissions. History is unavailable only while its query service is unavailable. There is no separate SQLite reader or history process.
- **Recovery.** The Recorder keeps process liveness and capture readiness separate. If the query service exits unexpectedly, the Recorder recovers it within a limited budget, whatever the capture intent. The Recorder recovers capture failures only while capture stays enabled and eligible. After that, it shows a visible failure. An intentional shutdown does not start recovery.

The Screenpipe fork is tracked source in `apps/desktop/native/screenpipe/`. Thus native changes, adapters and verification get one review, within the [licensing boundary](../../AGENTS.md#screenpipe-licensing-constraint). Desktop owns its Cargo build and packaging. Refer to the [native build guide](../../apps/desktop/scripts/screenpipe/README.md).
