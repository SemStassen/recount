import {
  RecordedActivityFailedError,
  RecordedActivityHistoryUnavailableError,
} from "@recount/interface/platform";
import { Effect } from "effect";

import { RecordedActivityEvidenceError } from "../../shared/recorded-activity-contracts.ts";
import { RecorderRpc } from "../../shared/recorder-connection/protocol.ts";
import { Recorder } from "../recorder.ts";
import type { RecorderError } from "../recorder.ts";

const historyError = (error: RecorderError) => {
  switch (error.reason) {
    case "historyUnavailableWhileDisabled": {
      return new RecordedActivityHistoryUnavailableError({
        reason: "disabled",
      });
    }

    case "screenpipeUnavailable": {
      return new RecordedActivityHistoryUnavailableError({
        reason: "captureUnavailable",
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

const recover = <A, E>(operation: Effect.Effect<A, E>) =>
  operation.pipe(
    Effect.catchCause((cause) =>
      Effect.logError("[recorder] RPC operation failed.", cause).pipe(
        Effect.andThen(Effect.fail(new RecordedActivityFailedError()))
      )
    )
  );

export const RecorderRpcHandlersLayer = RecorderRpc.toLayer(
  Effect.gen(function* () {
    const recorder = yield* Recorder;

    return {
      getRecordedActivityEvidence: ({ query }) =>
        recorder
          .getRecordedActivityEvidence(query)
          .pipe(
            Effect.mapError((error) =>
              error instanceof RecordedActivityEvidenceError
                ? error
                : historyError(error)
            )
          ),
      getCaptureStatus: () => recover(recorder.getCaptureStatus),
      setCaptureEnabled: ({ enabled }) =>
        recover(recorder.setCaptureEnabled(enabled)),
      retryCapture: () => recover(recorder.retryCapture),
      getRecordedActivitySummary: ({ query }) =>
        recorder
          .getRecordedActivitySummary(query)
          .pipe(Effect.mapError(historyError)),
    };
  })
);
