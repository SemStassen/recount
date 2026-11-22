# Work Suggestions

This folder changes recorded evidence into stored suggestions. The [desktop README](../../../AGENTS.md#daily-review-experimental-macos) tells when runs occur and how the user reviews suggestions.

## Generation

1. A run reads chronological evidence from the Recorder. It never uses a renderer channel, and it never enables capture.
2. The read pages through the OCR `/search` endpoint. It fails if the pages change during the read or if the evidence is more than 250 MB. It never returns partial evidence.
3. [Preparation](work-suggestion-preparation.ts) cuts focused activity into candidate blocks. Its limits are provisional. A moment with two focused contexts is ambiguous, and preparation never sends it to the classifier.
4. [Generation](work-suggestion-generation.ts) classifies each block against the Workspace's Projects and in-use Activities. It validates each answer and merges adjacent blocks of the same work.

If the classifier fails on one block, that block names no Project or Activity. If the classifier fails on all blocks, the run fails with the classifier's reason. Then the run stores nothing, and the next run tries again. A run without Recorded Activity starts no classifier. The `acquireClassifier` dependency of the workflow lets you replace the classifier.

[work-suggestion-host.ts](work-suggestion-host.ts) runs one generation at a time. A second request fails with `busy`. The host reports progress and cancels a run on request. It admits the next run only after the old run completes its cleanup.

## The suggestion timeline

[The timeline](work-suggestion-timeline.ts) holds the suggestions of each Workspace, their decisions and the time that runs covered. It stores them by instant in `daily-review/work-suggestions.json` in the data directory. All writes go through [one serialized store](work-suggestion-store.ts).

A day in a time zone is a `TimeRange` over the timeline. Time ranges are stored, and cross IPC, as epoch milliseconds (`TimeRangeFromMillis`). Thus a change of time zone keeps all decisions. The store removes a suggestion 14 days after it ends. Local history has the same retention.

Runs are incremental. Each day knows the point up to which its suggestions are final (`through`). A run adds only the work that finished after that point. Two things wait for the next run:

- The suggestion that is still in progress.
- The last minute of the run. Work that started in that minute is too short to be a block.

Decisions are settled time. When the user regenerates a day, the run replaces only the pending suggestions. It offers only the time that no decision covers. The timeline omits suggestions shorter than 10 minutes.

## The Work Classifier

[The Swift classifier](../../../native/work-classifier.swift) uses only Apple's on-device `SystemLanguageModel.default`. It starts one process for each run and a new session for each block. It keeps each request in a UTF-8 byte budget inside the 4,096-token context. An oversized request fails. The classifier never truncates it.

The classifier returns `appleIntelligenceOff`, `modelNotReady` or `unavailable` when the model cannot run. Build it with `native:build:classifier` (Xcode, macOS 26 SDK). The app works without it.
