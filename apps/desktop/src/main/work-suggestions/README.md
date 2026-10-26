# Work Suggestions

How recorded evidence becomes stored suggestions. When runs happen and how they are reviewed is in [the desktop README](../../../README.md#daily-review-experimental-macos).

## Generating

A run reads chronological evidence from the Recorder (never a renderer channel; it never enables capture). The read pages OCR `/search` and fails rather than return partial evidence on pagination drift or past a 250 MB budget. [Preparation](work-suggestion-preparation.ts) cuts focused activity into candidate blocks; its limits are provisional. Ambiguous moments, such as two focused contexts at once, are never classified. [Generation](work-suggestion-generation.ts) classifies each block against the Workspace's Projects and in-use Activities, validates the answer, and merges neighbouring blocks of the same work. A block the classifier fails on names nothing. A run that classifies nothing fails with the classifier's reason, so nothing is stored and the next run tries again. A run without recorded work starts no classifier. The classifier is replaceable at the workflow's injected `acquireClassifier`.

[work-suggestion-host.ts](work-suggestion-host.ts) runs one generation at a time (another request fails as `busy`), reports progress, and cancels on request, admitting the next run only after the old one cleaned up.

## The suggestion timeline

[The timeline](work-suggestion-timeline.ts) holds each Workspace's suggestions, their decisions and the time runs have covered, by instant, in `daily-review/suggestions.json` in the data directory. Every write goes through [one serialized store](work-suggestion-store.ts). A day in any time zone is a range over it, so a change of zone keeps every decision. Suggestions are removed 14 days after they end, matching local history retention.

Runs are incremental: each day shown knows how far its suggestions are final (`through`), and a run adds what finished since. Two things wait for the next run: the suggestion still in progress, and the run's last minute, where work too short to be a block may have started. Decisions are settled time. Regenerating a day replaces only pending suggestions and offers only the time no decision covers. Suggestions under 10 minutes are left out.

## The Work Classifier

[The Swift classifier](../../../native/work-classifier.swift) uses only Apple's on-device `SystemLanguageModel.default`, one process per run and a fresh session per block, with UTF-8 byte budgets inside the 4,096-token context; oversized requests fail rather than truncate. It returns `appleIntelligenceOff`, `modelNotReady` or `unavailable` when the model cannot run. Build it with `native:build:classifier` (Xcode, macOS 26 SDK); the app works without it.
