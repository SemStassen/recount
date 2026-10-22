import {
  RecordedActivityFailedError,
  RecordedActivityHistoryUnavailableError,
} from "@recount/app-ui/host";
import type { WorkSuggestions } from "@recount/app-ui/host";
import { Effect } from "effect";
import type { Context, Schema } from "effect";

import { applicationIpc } from "../bridge/application-bridge.ts";
import type {
  RecorderError,
  RecorderPreferenceStoreError,
} from "../recorder/errors.ts";
import type { Recorder } from "../recorder/recorder.ts";

/** Main-process execution policy; wire contracts remain independent of lifetime. */
export interface ApplicationIpcHandler {
  readonly lifetime: "document" | "application";
  readonly handle: (
    ...args: ReadonlyArray<Schema.Json | undefined>
  ) => Effect.Effect<Schema.Json, unknown>;
}

const { recordedActivity, workSuggestions } = applicationIpc;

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

const captureError = <A>(
  operation: Effect.Effect<A, RecorderError | RecorderPreferenceStoreError>
) =>
  operation.pipe(
    Effect.tapError((error) =>
      Effect.logError("[desktop] capture request failed.", error)
    ),
    Effect.mapError(() => new RecordedActivityFailedError())
  );

/** Capability handlers return Effects; operation contracts own IPC encoding. */
export const createRecordedActivityIpcHandlers = (
  recorder: Context.Service.Shape<typeof Recorder>
) =>
  ({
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
      lifetime: "application",
      handle: recordedActivity.retryCapture.handle(() =>
        captureError(recorder.retryCapture)
      ),
    },
    [recordedActivity.setCaptureEnabled.channel]: {
      lifetime: "application",
      handle: recordedActivity.setCaptureEnabled.handle(({ enabled }) =>
        captureError(recorder.setCaptureEnabled(enabled))
      ),
    },
  }) satisfies Record<string, ApplicationIpcHandler>;

export const createWorkSuggestionIpcHandlers = (host: WorkSuggestions) =>
  ({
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
  }) satisfies Record<string, ApplicationIpcHandler>;
