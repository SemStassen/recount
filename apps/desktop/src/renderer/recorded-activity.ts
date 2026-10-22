import { RecordedActivityFailedError } from "@recount/app-ui/host";
import type {
  RecordedActivitySummaryQuery,
  RecordedActivity,
} from "@recount/app-ui/host";
import { DateTime, Effect, Schema } from "effect";

import type { DesktopBridge } from "../ipc/contracts.ts";
import { desktopIpc } from "../ipc/contracts.ts";

const invoke = <A, E, Encoded extends Schema.Json>(
  operation: (bridge: DesktopBridge["recordedActivity"]) => Promise<Encoded>,
  operationContract: {
    readonly decode: (
      raw: Schema.Json
    ) => Effect.Effect<A, E | Schema.SchemaError>;
  }
) =>
  Effect.gen(function* () {
    const bridge = globalThis.window?.recount;

    if (!bridge) {
      return yield* Effect.die(new Error("The preload bridge is missing."));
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

/** Adapts the preload bridge to the shared capability contract. */
export const desktopRecordedActivity = {
  getRecordedActivitySummary: (query: RecordedActivitySummaryQuery) =>
    invoke(
      async (bridge) =>
        await bridge.getRecordedActivitySummary({
          query: {
            start: DateTime.formatIso(query.start),
            end: DateTime.formatIso(query.end),
          },
        }),
      desktopIpc.recordedActivity.getRecordedActivitySummary
    ),
  getCaptureStatus: invoke(
    async (bridge) => await bridge.getCaptureStatus(),
    desktopIpc.recordedActivity.getCaptureStatus
  ),
  retryCapture: invoke(
    async (bridge) => await bridge.retryCapture(),
    desktopIpc.recordedActivity.retryCapture
  ),
  setCaptureEnabled: (enabled) =>
    invoke(
      async (bridge) => await bridge.setCaptureEnabled({ enabled }),
      desktopIpc.recordedActivity.setCaptureEnabled
    ),
} satisfies RecordedActivity;
