---
name: screenpipe-logs
description: Inspect Recount recorder and native collector logs when diagnosing startup failures, capture errors, extraction issues or unexpected process exits.
---

# Recount recorder logs

Resolve the actual collector data directory from Recount's recorder configuration or an explicitly selected session. Do not assume `~/.screenpipe` or a removed Screenpipe desktop application's log directory. `RECOUNT_DESKTOP_DATA_DIR` configures the product's data root; the collector uses its `screenpipe` child directory.

With `SCREENPIPE_DATA_DIR` set to that collector directory, select a small relevant excerpt:

```sh
rg -n -i 'error|warn|permission|denied|panic|exit' "$SCREENPIPE_DATA_DIR" \
  --glob '*.log' --max-count 20
```

Correlate the time window with recorder lifecycle/supervision errors and the collector's health response. State when logs are absent or process output was intentionally discarded; absence of an error is not proof of working capture or extraction. Recount's application and background recorder are distinct runtimes.

Redact API keys, tokens, captured text, window titles, paths and other private observations before quoting excerpts. Keep the excerpt proportional to the failure being investigated. Preserve the local-source licensing boundary when consulting implementations; use the monorepo's native build guide for commands.
