import { RecordedActivityFailedError } from "@recount/interface/platform";
import { Effect } from "effect";

import type {
  RecorderConnectionShape,
  RecorderTransportError,
} from "../../../shared/recorder-connection/client.ts";
import { applicationIpc } from "../../bridge/application-bridge.ts";

const { recordedActivity } = applicationIpc;

const recoverTransport = <A, E extends { readonly _tag: string }, R>(
  operation: Effect.Effect<A, E | RecorderTransportError, R>
) =>
  operation.pipe(
    Effect.catchTag("desktop/RecorderTransportError", (cause) =>
      Effect.fail(new RecordedActivityFailedError()).pipe(
        Effect.tapError(() =>
          Effect.logError("[application] recorder request failed.", cause)
        )
      )
    )
  );

/** Capability handlers return Effects; operation contracts own IPC encoding. */
export const createRecordedActivityIpcHandlers = (
  recorder: RecorderConnectionShape
) => ({
  [recordedActivity.getRecordedActivitySummary.channel]:
    recordedActivity.getRecordedActivitySummary.handle((payload) =>
      recoverTransport(recorder.getRecordedActivitySummary(payload))
    ),
  [recordedActivity.getCaptureStatus.channel]:
    recordedActivity.getCaptureStatus.handle(() =>
      recoverTransport(recorder.getCaptureStatus())
    ),
  [recordedActivity.retryCapture.channel]: recordedActivity.retryCapture.handle(
    () => recoverTransport(recorder.retryCapture())
  ),
  [recordedActivity.setCaptureEnabled.channel]:
    recordedActivity.setCaptureEnabled.handle((payload) =>
      recoverTransport(recorder.setCaptureEnabled(payload))
    ),
});
