import { assert, describe, expect, it } from "@effect/vitest";
import { Cause, Effect, Exit } from "effect";

import { RecorderError } from "../../src/recorder/errors.ts";
import { Recorder } from "../../src/recorder/recorder.ts";
import {
  RecorderConnection,
  RecorderTransportError,
} from "../../src/shared/recorder-connection/client.ts";
import { recordedActivityQuery } from "../fixtures/recorded-activity-query.ts";
import { RecorderConnectionSpy } from "./recorder-connection.ts";
import { RecorderSpy } from "./recorder.ts";

const status = {
  captureEnabled: false,
  capture: { phase: "stopped" },
  historyAvailability: "recordingEngineUnavailable",
} as const;

describe("recorder test services", () => {
  it.effect(
    "records execution lazily and returns stable call snapshots",
    () => {
      let invocations = 0;

      return Effect.gen(function* () {
        const recorder = yield* Recorder;
        const control = yield* RecorderSpy;
        const operation = recorder.setCaptureEnabled(true);

        expect(invocations).toBe(0);
        expect(yield* control.calls).toStrictEqual([]);
        expect(yield* operation).toStrictEqual(status);
        const first = yield* control.calls;
        yield* operation;

        expect(invocations).toBe(2);
        expect(first).toStrictEqual([
          { method: "setCaptureEnabled", enabled: true },
        ]);
        expect(yield* control.calls).toStrictEqual([...first, ...first]);
      }).pipe(
        Effect.provide(
          RecorderSpy.layer({
            setCaptureEnabled: () => {
              invocations += 1;

              return Effect.succeed(status);
            },
          })
        )
      );
    }
  );

  it.effect(
    "preserves expected failures and defects on unconfigured operations",
    () => {
      const failure = new RecorderError({
        reason: "recordingEngineUnavailable",
      });

      return Effect.gen(function* () {
        const recorder = yield* Recorder;
        const control = yield* RecorderSpy;

        expect(
          yield* recorder
            .getRecordedActivitySummary(recordedActivityQuery)
            .pipe(Effect.flip)
        ).toBe(failure);

        const unconfigured = yield* recorder.retryCapture.pipe(Effect.exit);
        Exit.match(unconfigured, {
          onFailure: (cause) => {
            expect(Cause.pretty(cause)).toContain(
              "Unexpected Recorder.retryCapture"
            );
          },
          onSuccess: () => assert.fail("An unconfigured operation must defect"),
        });
        expect(yield* control.calls).toStrictEqual([
          {
            method: "getRecordedActivitySummary",
            query: recordedActivityQuery,
          },
          { method: "retryCapture" },
        ]);
      }).pipe(
        Effect.provide(
          RecorderSpy.layer({
            getRecordedActivitySummary: () => Effect.fail(failure),
          })
        )
      );
    }
  );

  it.effect(
    "keeps observations fresh when the same layer definition is acquired twice",
    () => {
      const layer = RecorderSpy.layer({
        getCaptureStatus: Effect.succeed(status),
      });

      const probe = Effect.gen(function* () {
        const recorder = yield* Recorder;
        const control = yield* RecorderSpy;
        expect(yield* control.calls).toStrictEqual([]);
        yield* recorder.getCaptureStatus;

        return yield* control.calls;
      }).pipe(Effect.provide(layer));

      return Effect.gen(function* () {
        const first = yield* probe;
        const second = yield* probe;
        expect(first).toStrictEqual([{ method: "getCaptureStatus" }]);
        expect(second).toStrictEqual(first);
      });
    }
  );

  it.effect(
    "records decoded transport payloads and retains transport error identity",
    () => {
      const failure = new RecorderTransportError({ cause: "offline" });

      return Effect.gen(function* () {
        const client = yield* RecorderConnection;
        const control = yield* RecorderConnectionSpy;
        const operation = client.setCaptureEnabled({ enabled: true });
        expect(yield* control.calls).toStrictEqual([]);

        yield* operation;
        expect(yield* client.getCaptureStatus().pipe(Effect.flip)).toBe(
          failure
        );
        expect(yield* control.calls).toStrictEqual([
          { method: "setCaptureEnabled", payload: { enabled: true } },
          { method: "getCaptureStatus" },
        ]);
      }).pipe(
        Effect.provide(
          RecorderConnectionSpy.layer({
            setCaptureEnabled: () => Effect.succeed(status),
            getCaptureStatus: () => Effect.fail(failure),
          })
        )
      );
    }
  );
});
