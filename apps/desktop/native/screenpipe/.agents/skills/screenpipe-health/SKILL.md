---
name: screenpipe-health
description: Diagnose Recount's local collector health, process state, capture readiness or missing observations. Use when investigating native recorder failures.
---

# Local collector health

Use Recount's recorder status and the collector's actual session endpoint. Recount assigns a dynamic port; `localhost:3030` and upstream desktop process names are not reliable defaults. Read the desktop recorder composition/session code and the native build guide for current process arguments and ownership.

For an explicitly selected session, set `SCREENPIPE_BASE_URL` and `SCREENPIPE_LOCAL_API_KEY` in the command environment, then inspect bounded health metadata:

```sh
curl --fail --silent --show-error --max-time 5 \
  -H "Authorization: Bearer $SCREENPIPE_LOCAL_API_KEY" \
  "$SCREENPIPE_BASE_URL/health" | jq '{status, frame_status, audio_status}'
```

Distinguish persisted Capture Enabled intent, collector process liveness and capture readiness. History stays available while capture is disabled; the engine starts with capture stopped and serves history until the recorder enables capture. Recount's ordinary collector session disables audio, keyboard and clipboard capture; an inactive audio pipeline does not establish a regression.

For native logs, use the sibling `screenpipe-logs` skill. For response fields, use the local Rust routes rather than newer upstream documentation. Check macOS permission state through the owning runtime or System Settings when relevant.

Keep diagnosis observational unless the user requests recovery or capture changes. Starting a second collector, enabling capture, changing permissions, or killing a running product is not a health probe. Never print credentials or raw recorded content merely to establish health.
