# Recorder

Start at [recorder.ts](recorder.ts). The Recorder keeps two things apart:

- What the user wants: `isCaptureEnabled`.
- What the machine does: sleep, lock and the engine state.

One state lock serializes all transitions. Thus disable, wake and recovery cannot each decide to restart capture. Consent, readiness waits, child termination and query results run outside the lock. Thus a slow history read never blocks pause or shutdown. A separate intent lock serializes the preference writes.

- **Enable** saves `true`, then starts capture. **Disable** stops capture, then saves `false`. Thus a disk failure cannot leave capture on.
- Each acquisition attempt has a scope that owns its child process and its queries. An old attempt cannot publish readiness. A new attempt starts only after the old cleanup is complete.
- A transient engine failure gets three automatic retries, 1, 2 and 3 seconds apart. A missing helper, a configuration error and denied consent need a manual retry.
- An engine defect stops the Recorder root after cleanup.
- Sleep and lock stop capture. Capture starts again only when both are clear.

`setCaptureEnabled(true)` and `retryCapture` are different:

| Situation | Enable capture | Retry capture |
| --- | --- | --- |
| Saved preference | Saves `true` first. A storage failure prevents the start. | No change |
| Capture disabled | Enables capture, then starts it when possible | Capture stays disabled. The recording engine can recover. |
| Recording engine failed | Does not restart the engine | Starts a new engine attempt, also while capture is disabled |

Both operations reset the recovery budget. Both can return `capture: { phase: "starting" }`, because success means only that the start began. Thus callers read the returned status. Retry never enables capture and never uses preference storage.
