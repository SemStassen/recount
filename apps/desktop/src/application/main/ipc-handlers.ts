import { RecordedActivityFailedError } from "@recount/app-ui/host";
import type { WorkSuggestions } from "@recount/app-ui/host";
import { Effect } from "effect";
import type { Schema } from "effect";

import type {
  RecorderConnectionShape,
  RecorderTransportError,
} from "../../shared/recorder-connection/client.ts";
import { applicationIpc } from "../bridge/application-bridge.ts";

/** Main-process execution policy; wire contracts remain independent of lifetime. */
export interface ApplicationIpcHandler {
  readonly lifetime: "document" | "application";
  readonly handle: (
    ...args: ReadonlyArray<Schema.Json | undefined>
  ) => Effect.Effect<Schema.Json, unknown>;
}

const { recordedActivity, workSuggestions } = applicationIpc;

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
) =>
  ({
    [recordedActivity.getRecordedActivitySummary.channel]: {
      lifetime: "document",
      handle: recordedActivity.getRecordedActivitySummary.handle((payload) =>
        recoverTransport(recorder.getRecordedActivitySummary(payload))
      ),
    },
    [recordedActivity.getCaptureStatus.channel]: {
      lifetime: "document",
      handle: recordedActivity.getCaptureStatus.handle(() =>
        recoverTransport(recorder.getCaptureStatus())
      ),
    },
    // Accepted capture mutations outlive the requesting document.
    [recordedActivity.retryCapture.channel]: {
      lifetime: "application",
      handle: recordedActivity.retryCapture.handle(() =>
        recoverTransport(recorder.retryCapture())
      ),
    },
    [recordedActivity.setCaptureEnabled.channel]: {
      lifetime: "application",
      handle: recordedActivity.setCaptureEnabled.handle((payload) =>
        recoverTransport(recorder.setCaptureEnabled(payload))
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
