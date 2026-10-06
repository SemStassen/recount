import { RecordedActivityFailedError } from "@recount/interface/platform";
import type {
  RecordedActivitySummaryQuery,
  RecordedActivity,
} from "@recount/interface/platform";
import { DateTime, Effect, Schema } from "effect";

import type { ApplicationBridge } from "../bridge/application-bridge.ts";
import { applicationIpc } from "../bridge/application-bridge.ts";

const invoke = <A, E, Encoded extends Schema.Json>(
  operation: (
    bridge: ApplicationBridge["recordedActivity"]
  ) => Promise<Encoded>,
  operationContract: {
    readonly decode: (
      raw: Schema.Json
    ) => Effect.Effect<A, E | Schema.SchemaError>;
  }
) =>
  Effect.gen(function* () {
    const bridge = globalThis.window?.recount;

    if (!bridge) {
      return yield* Effect.die(
        new Error("The application preload bridge is missing.")
      );
    }

    const raw = yield* Effect.tryPromise(
      async () => await operation(bridge.recordedActivity)
    ).pipe(
      Effect.tapError(Effect.logError),
      Effect.mapError(() => new RecordedActivityFailedError({}))
    );

    return yield* operationContract
      .decode(raw)
      .pipe(
        Effect.mapError((error) =>
          Schema.isSchemaError(error)
            ? new RecordedActivityFailedError({})
            : error
        )
      );
  });

/** Adapts the application preload bridge to the shared capability contract. */
export const applicationRecordedActivity = {
  getRecordedActivitySummary: (query: RecordedActivitySummaryQuery) =>
    invoke(
      async (bridge) =>
        await bridge.getRecordedActivitySummary({
          query: {
            start: DateTime.formatIso(query.start),
            end: DateTime.formatIso(query.end),
          },
        }),
      applicationIpc.recordedActivity.getRecordedActivitySummary
    ),
  getCaptureStatus: () =>
    invoke(
      async (bridge) => await bridge.getCaptureStatus(),
      applicationIpc.recordedActivity.getCaptureStatus
    ),
  retryCapture: () =>
    invoke(
      async (bridge) => await bridge.retryCapture(),
      applicationIpc.recordedActivity.retryCapture
    ),
  setCaptureEnabled: (enabled) =>
    invoke(
      async (bridge) => await bridge.setCaptureEnabled({ enabled }),
      applicationIpc.recordedActivity.setCaptureEnabled
    ),
} satisfies RecordedActivity;
