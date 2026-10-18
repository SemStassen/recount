import {
  RecordedActivityFailedError,
  RecordedActivityHistoryUnavailableError,
} from "@recount/app-ui/host";
import { Effect } from "effect";

import { RecordedActivityEvidenceError } from "../../shared/recorded-activity-contracts.ts";
import { RecorderRpc } from "../../shared/recorder-connection/protocol.ts";
import type { RecorderError, RecorderPreferenceStoreError } from "../errors.ts";
import { Recorder } from "../recorder.ts";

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

const recover = <A>(
  operation: Effect.Effect<A, RecorderError | RecorderPreferenceStoreError>
) =>
  operation.pipe(
    Effect.matchEffect({
      onSuccess: Effect.succeed,
      onFailure: (error) =>
        Effect.logError("[recorder] RPC operation failed.", error).pipe(
          Effect.andThen(Effect.fail(new RecordedActivityFailedError()))
        ),
    })
  );

const recoverDefects = <A, E>(operation: Effect.Effect<A, E>) =>
  operation.pipe(
    Effect.catchDefect((cause) =>
      Effect.logError("[recorder] RPC defect.", cause).pipe(
        Effect.andThen(Effect.fail(new RecordedActivityFailedError()))
      )
    )
  );

export const RecorderRpcHandlersLayer = RecorderRpc.toLayer(
  Effect.gen(function* () {
    const recorder = yield* Recorder;

    return {
      getRecordedActivityEvidence: ({ query }) =>
        recorder.getRecordedActivityEvidence(query).pipe(
          Effect.mapError((error) =>
            error instanceof RecordedActivityEvidenceError
              ? error
              : historyError(error)
          ),
          recoverDefects
        ),
      getCaptureStatus: () =>
        recoverDefects(recover(recorder.getCaptureStatus)),
      setCaptureEnabled: ({ enabled }) =>
        recoverDefects(recover(recorder.setCaptureEnabled(enabled))),
      retryCapture: () => recoverDefects(recover(recorder.retryCapture)),
      getRecordedActivitySummary: ({ query }) =>
        recorder
          .getRecordedActivitySummary(query)
          .pipe(Effect.mapError(historyError), recoverDefects),
    };
  })
);
