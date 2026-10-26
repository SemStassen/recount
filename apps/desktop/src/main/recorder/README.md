# Recorder

Start at [recorder.ts](recorder.ts). It separates what the user wants (`captureEnabled`) from what the machine is doing (sleep, lock, engine state). One state lock serializes transitions so disable, wake and recovery cannot each decide to restart capture; consent, readiness waits, child termination and query results happen outside it, so slow history reads never block pause or shutdown. A separate intent lock serializes preference writes.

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
