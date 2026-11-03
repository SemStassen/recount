import { Effect } from "effect";
import type { Schema } from "effect";

import { desktopIpc } from "../ipc/contracts.ts";
import { DailyReviewStore } from "./daily-review/daily-review-store.ts";
import { Recorder } from "./recorder/recorder.ts";
import { WorkSuggestionHost } from "./work-suggestions/work-suggestion-host.ts";

/** Main-process execution policy; wire contracts remain independent of lifetime. */
export interface DesktopIpcHandler {
  readonly lifetime: "document" | "process";
  readonly handle: (
    ...args: ReadonlyArray<Schema.Json | undefined>
  ) => Effect.Effect<Schema.Json, unknown>;
}

const { recordedActivity, workSuggestions } = desktopIpc;

/** Capability handlers return Effects; operation contracts own IPC encoding. */
export const recordedActivityIpcHandlers = Effect.gen(function* () {
  const recorder = yield* Recorder;

  return {
    [recordedActivity.getRecordedActivitySummary.channel]: {
      lifetime: "document",
      handle: recordedActivity.getRecordedActivitySummary.handle(({ query }) =>
        recorder.getRecordedActivitySummary(query)
      ),
    },
    [recordedActivity.getCaptureStatus.channel]: {
      lifetime: "document",
      handle: recordedActivity.getCaptureStatus.handle(
        () => recorder.getCaptureStatus
      ),
    },
    // Accepted capture mutations outlive the requesting document.
    [recordedActivity.retryCapture.channel]: {
      lifetime: "process",
      handle: recordedActivity.retryCapture.handle(() => recorder.retryCapture),
    },
    [recordedActivity.setCaptureEnabled.channel]: {
      lifetime: "process",
      handle: recordedActivity.setCaptureEnabled.handle(({ enabled }) =>
        recorder.setCaptureEnabled(enabled)
      ),
    },
  } satisfies Record<string, DesktopIpcHandler>;
});

export const workSuggestionIpcHandlers = Effect.gen(function* () {
  const workSuggestionHost = yield* WorkSuggestionHost;
  const dailyReviewStore = yield* DailyReviewStore;

  return {
    [workSuggestions.generate.channel]: {
      lifetime: "document",
      handle: workSuggestions.generate.handle((request) =>
        workSuggestionHost.generate(request)
      ),
    },
    [workSuggestions.progress.channel]: {
      lifetime: "document",
      handle: workSuggestions.progress.handle(({ runId }) =>
        workSuggestionHost.progress(runId)
      ),
    },
    [workSuggestions.cancel.channel]: {
      lifetime: "document",
      handle: workSuggestions.cancel.handle(({ runId }) =>
        workSuggestionHost.cancel(runId)
      ),
    },
    [workSuggestions.listForDay.channel]: {
      lifetime: "document",
      handle: workSuggestions.listForDay.handle((dayRange) =>
        workSuggestionHost.listForDay(dayRange)
      ),
    },
    // The interface acted on this decision, so the host must store it, also if the window closes.
    [workSuggestions.recordDecision.channel]: {
      lifetime: "process",
      handle: workSuggestions.recordDecision.handle(({ dayRange, decision }) =>
        workSuggestionHost.recordDecision(dayRange, decision)
      ),
    },
    [workSuggestions.getSettings.channel]: {
      lifetime: "document",
      handle: workSuggestions.getSettings.handle(() =>
        dailyReviewStore.get.pipe(Effect.map(({ settings }) => settings))
      ),
    },
    [workSuggestions.setSettings.channel]: {
      lifetime: "process",
      handle: workSuggestions.setSettings.handle((settings) =>
        dailyReviewStore
          .update((current) => ({ ...current, settings }))
          .pipe(Effect.asVoid)
      ),
    },
    [workSuggestions.setActiveWorkspace.channel]: {
      lifetime: "process",
      handle: workSuggestions.setActiveWorkspace.handle((activeWorkspace) =>
        dailyReviewStore
          .update((current) => ({ ...current, activeWorkspace }))
          .pipe(Effect.asVoid)
      ),
    },
    [workSuggestions.takeDayToOpen.channel]: {
      lifetime: "document",
      handle: workSuggestions.takeDayToOpen.handle(
        () => dailyReviewStore.takeDayToOpen
      ),
    },
  } satisfies Record<string, DesktopIpcHandler>;
});
