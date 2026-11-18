---
status: accepted
---

# Separate capture ownership from the dashboard and history availability

One menu-bar Electron process owns Screen Capture. The dashboard is an optional window, so closing or crashing its renderer does not stop capture. Existing renderer and child-process boundaries provide isolation. Work that can stall or crash the main process belongs in an Electron utility process.

We rejected a second always-running Electron app. It protected only against a dashboard main-process crash. It required two profiles, singleton locks, loopback RPC, coordinated quits and an update handoff. No supervisor restarts a crashed main process yet.

- **Local ownership.** Recorded Activity and Capture Enabled belong to the local OS user, not a Recount User, Session or Workspace. Sign-in, sign-out, Workspace changes and backend outages do not change capture or history access. Nothing is uploaded without a separate explicit policy.
- **Intent.** Persist `isCaptureEnabled`, initially false, independently of process state. Launch, wake and unlock restore eligible capture without the dashboard or backend. Sleep and lock stop capture without changing intent. Unavailable intervals are not observations.
- **History.** Keep the engine's query service available while capture is disabled, without capture permissions. Do not introduce a second SQLite reader or history process.
- **Recovery.** Recover the query service within a bounded budget regardless of capture intent. Recover capture only while enabled and eligible. Report exhausted recovery, and never recover an intentional shutdown.

The [desktop guide](../../apps/desktop/AGENTS.md) owns quit behavior, login launches, local paths and update prerequisites. The [Recorder guide](../../apps/desktop/src/main/recorder/AGENTS.md) owns transition and recovery mechanics.

Keep the Screenpipe fork, adapters and verification in one repository review. Desktop owns its [native build](../../apps/desktop/scripts/screenpipe/AGENTS.md) within the [licensing boundary](../../AGENTS.md#screenpipe-licensing-constraint).
