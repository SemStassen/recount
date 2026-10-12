import { Context, Effect, Layer } from "effect";

import { RecorderConnection } from "../../src/shared/recorder-connection/client.ts";
import type { RecorderConnectionShape } from "../../src/shared/recorder-connection/client.ts";
import { createCallLog } from "./call-log.ts";

const makeRecorderConnectionStub = (
  overrides: Partial<RecorderConnectionShape>
) =>
  RecorderConnection.of({
    getCaptureStatus: () =>
      Effect.die(new Error("Unexpected RecorderConnection.getCaptureStatus")),
    retryCapture: () =>
      Effect.die(new Error("Unexpected RecorderConnection.retryCapture")),
    setCaptureEnabled: () =>
      Effect.die(new Error("Unexpected RecorderConnection.setCaptureEnabled")),
    getRecordedActivitySummary: () =>
      Effect.die(
        new Error("Unexpected RecorderConnection.getRecordedActivitySummary")
      ),
    getRecordedActivityEvidence: () =>
      Effect.die(
        new Error("Unexpected RecorderConnection.getRecordedActivityEvidence")
      ),
    ...overrides,
  });

type RecorderConnectionCall =
  | { readonly method: "getCaptureStatus" | "retryCapture" }
  | {
      readonly method: "setCaptureEnabled";
      readonly payload: Parameters<
        RecorderConnectionShape["setCaptureEnabled"]
      >[0];
    }
  | {
      readonly method: "getRecordedActivitySummary";
      readonly payload: Parameters<
        RecorderConnectionShape["getRecordedActivitySummary"]
      >[0];
    }
  | {
      readonly method: "getRecordedActivityEvidence";
      readonly payload: Parameters<
        RecorderConnectionShape["getRecordedActivityEvidence"]
      >[0];
    };

/** A transport-client substitute, distinct from the recorder capability. */
export class RecorderConnectionSpy extends Context.Service<
  RecorderConnectionSpy,
  { readonly calls: Effect.Effect<ReadonlyArray<RecorderConnectionCall>> }
>()("@recount/desktop/tests/RecorderConnectionSpy") {
  static readonly layer = (overrides: Partial<RecorderConnectionShape> = {}) =>
    Layer.effectContext(
      Effect.sync(() => {
        const { calls, observe } = createCallLog<RecorderConnectionCall>();
        const stub = makeRecorderConnectionStub(overrides);

        const connection = RecorderConnection.of({
          getCaptureStatus: () =>
            observe({ method: "getCaptureStatus" }, () =>
              stub.getCaptureStatus()
            ),
          retryCapture: () =>
            observe({ method: "retryCapture" }, () => stub.retryCapture()),
          setCaptureEnabled: (payload) =>
            observe({ method: "setCaptureEnabled", payload }, () =>
              stub.setCaptureEnabled(payload)
            ),
          getRecordedActivitySummary: (payload) =>
            observe({ method: "getRecordedActivitySummary", payload }, () =>
              stub.getRecordedActivitySummary(payload)
            ),
          getRecordedActivityEvidence: (payload) =>
            observe({ method: "getRecordedActivityEvidence", payload }, () =>
              stub.getRecordedActivityEvidence(payload)
            ),
        });

        return Context.make(RecorderConnection, connection).pipe(
          Context.add(
            RecorderConnectionSpy,
            RecorderConnectionSpy.of({ calls })
          )
        );
      })
    );
}
