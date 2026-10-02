# Screenpipe retry versus capture preference

`setCapturePreference` changes whether the user wants screen capture enabled. `retryScreenpipeStartup` retries a failed Screenpipe process without changing that preference.

They are **not interchangeable in the current implementation**. Calling `setCapturePreference("enabled")` when Screenpipe is `failed` does not immediately restart it. My earlier explanation that it already did was incorrect.

## Current behavior

| Situation or side effect | `setCapturePreference("enabled")` | `retryScreenpipeStartup` |
| --- | --- | --- |
| Saved preference | Saves `enabled`, even if already enabled | Leaves storage untouched |
| In-memory preference | Sets `enabled` after saving succeeds | Leaves the preference unchanged |
| Automatic recovery counter | Resets after saving succeeds | Resets without saving |
| Screenpipe is stopped, capture is allowed | Starts Screenpipe | Does not start it |
| Screenpipe is failed, preference is enabled, capture is allowed | Leaves it failed; an existing scheduled recovery may still run | Moves it to stopped, then attempts startup |
| Capture is paused | Enables capture and attempts startup if stopped | Does not enable capture or start Screenpipe |
| Screenpipe is already running and capture is allowed | Leaves it running | Leaves it running |
| Preference storage fails | Fails before enabling or attempting startup | Has no preference-storage dependency |

Both operations reject requests during shutdown and return the resulting status when they complete successfully. Both respect sleep and screen-lock restrictions; neither forces capture while the device is sleeping or locked.

### Why setting enabled does not retry a failure

The tracker reconciles capture using these rules:

1. If capture is not allowed, stop Screenpipe.
2. Otherwise, start Screenpipe only when its state is `stopped`.

`setCapturePreference("enabled")` saves the preference and runs reconciliation, but does not change `failed` to `stopped`. `retryScreenpipeStartup` performs that transition when capture is enabled, then runs the same reconciliation.

Both reset the recovery counter. Resetting the counter alone does not schedule a new recovery attempt. An already scheduled attempt can still run.

### Pausing is a separate safety case

`setCapturePreference("paused")` stops capture **before** saving the preference. If saving fails, capture still stops for the current process, but the saved preference may remain enabled. This is why the UI must show mutation errors even when a subsequent status read succeeds.

### A completed request is not proof of successful startup

Startup failures are caught inside reconciliation, logged, and reflected in the returned status as `screenpipeState: "failed"`. They can also trigger automatic recovery. The UI needs to inspect status as well as display request errors.

## Could we combine the operations?

Yes, but simply replacing `retryScreenpipeStartup` with `setCapturePreference("enabled")` would lose immediate retry behavior for a failed process.

To combine them, enabling capture would also need to move a failed process to `stopped` before reconciliation. The Retry button could then call the same operation. That would reduce the API surface, with two behavioral tradeoffs:

- Retrying would save the already-enabled preference and could fail on storage.
- Retrying would also express enable intent, rather than only recovery intent. If capture became paused before the request reached the tracker, it would enable capture; the current retry operation leaves it paused.

Keeping separate operations preserves those distinctions. Combining them is an option, not an implemented or accepted decision.

## Implementation reference

- [Tracker](../apps/desktop/src/tracker/tracker.ts): preference changes, manual retry, reconciliation, and automatic recovery.
- [Tracker controls](../packages/interface/src/routes/_app/_ready/$workspaceSlug/settings/observation/-components/tracker-controls.tsx): enable/disable and retry actions.
- [Capture ownership decision](adr/0007-separate-capture-intent-from-history-availability.md): capture intent and history availability.
