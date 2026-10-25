import {
  RecordedActivityFailedError,
  RecordedActivityHistoryUnavailableError,
} from "@recount/app-ui/host";
import { Effect } from "effect";
import type { Schema } from "effect";

import { desktopIpc } from "../ipc/contracts.ts";
import { DailyReviewStore } from "./daily-review/daily-review-store.ts";
import type { RecorderError } from "./recorder/errors.ts";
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

const historyError = (error: RecorderError) => {
  switch (error.reason) {
    case "recordingEngineUnavailable": {
      return new RecordedActivityHistoryUnavailableError({
        reason: "recordingEngineUnavailable",
      });
    }

    case "shuttingDown":
    case "queryCancelled": {
      return new RecordedActivityFailedError();
    }

    default: {
      return error.reason satisfies never;
    }
  }
};

/** Capability handlers return Effects; operation contracts own IPC encoding. */
export const recordedActivityIpcHandlers = Effect.gen(function* () {
  const recorder = yield* Recorder;

  return {
    [recordedActivity.getRecordedActivitySummary.channel]: {
      lifetime: "document",
      handle: recordedActivity.getRecordedActivitySummary.handle(({ query }) =>
        recorder
          .getRecordedActivitySummary(query)
          .pipe(Effect.mapError(historyError))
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
      handle: recordedActivity.retryCapture.handle(() =>
        recorder.retryCapture.pipe(
          Effect.mapError(() => new RecordedActivityFailedError())
        )
      ),
    },
    [recordedActivity.setCaptureEnabled.channel]: {
      lifetime: "process",
      handle: recordedActivity.setCaptureEnabled.handle(({ enabled }) =>
        recorder
          .setCaptureEnabled(enabled)
          .pipe(Effect.mapError(() => new RecordedActivityFailedError()))
      ),
    },
  } satisfies Record<string, DesktopIpcHandler>;
});

export const workSuggestionIpcHandlers = Effect.gen(function* () {
  const host = yield* WorkSuggestionHost;
  const dailyReview = yield* DailyReviewStore;

  return {
    [workSuggestions.generate.channel]: {
      lifetime: "document",
      handle: workSuggestions.generate.handle((request) =>
        host.generate(request)
      ),
    },
    [workSuggestions.progress.channel]: {
      lifetime: "document",
      handle: workSuggestions.progress.handle(({ runId }) =>
        host.progress(runId)
      ),
    },
    [workSuggestions.cancel.channel]: {
      lifetime: "document",
      handle: workSuggestions.cancel.handle(({ runId }) => host.cancel(runId)),
    },
    [workSuggestions.listForDay.channel]: {
      lifetime: "document",
      handle: workSuggestions.listForDay.handle((dayRange) =>
        host.listForDay(dayRange)
      ),
    },
    // A decision the interface acted on must be stored even if the window closes.
    [workSuggestions.recordDecision.channel]: {
      lifetime: "process",
      handle: workSuggestions.recordDecision.handle(({ dayRange, decision }) =>
        host.recordDecision(dayRange, decision)
      ),
    },
    [workSuggestions.getSettings.channel]: {
      lifetime: "document",
      handle: workSuggestions.getSettings.handle(() =>
        dailyReview.get.pipe(Effect.map(({ settings }) => settings))
      ),
    },
    [workSuggestions.setSettings.channel]: {
      lifetime: "process",
      handle: workSuggestions.setSettings.handle((settings) =>
        dailyReview
          .update((current) => ({ ...current, settings }))
          .pipe(Effect.asVoid)
      ),
    },
    [workSuggestions.setActiveWorkspace.channel]: {
      lifetime: "process",
      handle: workSuggestions.setActiveWorkspace.handle((activeWorkspace) =>
        dailyReview
          .update((current) => ({ ...current, activeWorkspace }))
          .pipe(Effect.asVoid)
      ),
    },
    [workSuggestions.takeDayToOpen.channel]: {
      lifetime: "document",
      handle: workSuggestions.takeDayToOpen.handle(
        () => dailyReview.takeDayToOpen
      ),
    },
  } satisfies Record<string, DesktopIpcHandler>;
});
