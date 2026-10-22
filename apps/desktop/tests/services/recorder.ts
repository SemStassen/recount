import { Context, Effect, Layer, Stream } from "effect";

import { Recorder } from "../../src/main/recorder/recorder.ts";
import { createCallLog } from "./call-log.ts";

type RecorderShape = Context.Service.Shape<typeof Recorder>;

const makeRecorderStub = (overrides: Partial<RecorderShape>) =>
  Recorder.of({
    run: Effect.die(new Error("Unexpected Recorder.run")),
    getCaptureStatus: Effect.die(
      new Error("Unexpected Recorder.getCaptureStatus")
    ),
    captureStatusChanges: Stream.die(
      new Error("Unexpected Recorder.captureStatusChanges")
    ),
    retryCapture: Effect.die(new Error("Unexpected Recorder.retryCapture")),
    setCaptureEnabled: () =>
      Effect.die(new Error("Unexpected Recorder.setCaptureEnabled")),
    handlePowerEvent: () =>
      Effect.die(new Error("Unexpected Recorder.handlePowerEvent")),
    getRecordedActivitySummary: () =>
      Effect.die(new Error("Unexpected Recorder.getRecordedActivitySummary")),
    getRecordedActivityEvidence: () =>
      Effect.die(new Error("Unexpected Recorder.getRecordedActivityEvidence")),
    ...overrides,
  });

type RecorderCall =
  | {
      readonly method: "getCaptureStatus" | "retryCapture" | "run";
    }
  | { readonly method: "setCaptureEnabled"; readonly enabled: boolean }
  | {
      readonly method: "handlePowerEvent";
      readonly event: Parameters<RecorderShape["handlePowerEvent"]>[0];
    }
  | {
      readonly method: "getRecordedActivitySummary";
      readonly query: Parameters<
        RecorderShape["getRecordedActivitySummary"]
      >[0];
    }
  | {
      readonly method: "getRecordedActivityEvidence";
      readonly query: Parameters<
        RecorderShape["getRecordedActivityEvidence"]
      >[0];
    };

/** Normal Recorder behavior is supplied explicitly; observations are test-only. */
export class RecorderSpy extends Context.Service<
  RecorderSpy,
  { readonly calls: Effect.Effect<ReadonlyArray<RecorderCall>> }
>()("@recount/desktop/tests/RecorderSpy") {
  /** Allocate observations on acquisition, not when the layer is declared. */
  static readonly layer = (overrides: Partial<RecorderShape> = {}) =>
    Layer.effectContext(
      Effect.sync(() => {
        const { calls, observe } = createCallLog<RecorderCall>();
        const stub = makeRecorderStub(overrides);

        const recorder = Recorder.of({
          run: observe({ method: "run" }, () => stub.run),
          getCaptureStatus: observe(
            { method: "getCaptureStatus" },
            () => stub.getCaptureStatus
          ),
          captureStatusChanges: stub.captureStatusChanges,
          retryCapture: observe(
            { method: "retryCapture" },
            () => stub.retryCapture
          ),
          setCaptureEnabled: (isEnabled) =>
            observe({ method: "setCaptureEnabled", enabled: isEnabled }, () =>
              stub.setCaptureEnabled(isEnabled)
            ),
          handlePowerEvent: (event) =>
            observe({ method: "handlePowerEvent", event }, () =>
              stub.handlePowerEvent(event)
            ),
          getRecordedActivitySummary: (query) =>
            observe({ method: "getRecordedActivitySummary", query }, () =>
              stub.getRecordedActivitySummary(query)
            ),
          getRecordedActivityEvidence: (query) =>
            observe({ method: "getRecordedActivityEvidence", query }, () =>
              stub.getRecordedActivityEvidence(query)
            ),
        });

        return Context.make(Recorder, recorder).pipe(
          Context.add(RecorderSpy, RecorderSpy.of({ calls }))
        );
      })
    );
}
