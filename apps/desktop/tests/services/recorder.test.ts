import { assert, describe, it } from "@effect/vitest";
import { Cause, Effect, Exit } from "effect";

import { RecorderError } from "../../src/recorder/errors.ts";
import { Recorder } from "../../src/recorder/recorder.ts";
import {
  RecorderConnection,
  RecorderTransportError,
} from "../../src/shared/recorder-connection/client.ts";
import { recordedActivityQuery } from "../fixtures/recorded-activity-query.ts";
import { RecorderConnectionTest } from "./recorder-connection.ts";
import { RecorderTest } from "./recorder.ts";

const status = {
  captureEnabled: false,
  captureState: "stopped",
  historyAvailability: "unavailableWhileDisabled",
} as const;

describe("recorder test services", () => {
  it.effect(
    "records execution lazily and returns stable call snapshots",
    () => {
      let invocations = 0;

      return Effect.gen(function* () {
        const recorder = yield* Recorder;
        const control = yield* RecorderTest;
        const operation = recorder.setCaptureEnabled(true);

        assert.strictEqual(invocations, 0);
        assert.deepStrictEqual(yield* control.calls, []);
        assert.deepStrictEqual(yield* operation, status);
        const first = yield* control.calls;
        yield* operation;

        assert.strictEqual(invocations, 2);
        assert.deepStrictEqual(first, [
          { method: "setCaptureEnabled", enabled: true },
        ]);
        assert.deepStrictEqual(yield* control.calls, [...first, ...first]);
      }).pipe(
        Effect.provide(
          RecorderTest.layer({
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
        reason: "historyUnavailableWhileDisabled",
      });

      return Effect.gen(function* () {
        const recorder = yield* Recorder;
        const control = yield* RecorderTest;

        assert.strictEqual(
          yield* recorder
            .getRecordedActivitySummary(recordedActivityQuery)
            .pipe(Effect.flip),
          failure
        );

        const unconfigured = yield* recorder.retryCapture.pipe(Effect.exit);
        Exit.match(unconfigured, {
          onFailure: (cause) => {
            assert.include(
              Cause.pretty(cause),
              "Unexpected Recorder.retryCapture"
            );
          },
          onSuccess: () => assert.fail("An unconfigured operation must defect"),
        });
        assert.deepStrictEqual(yield* control.calls, [
          {
            method: "getRecordedActivitySummary",
            query: recordedActivityQuery,
          },
          { method: "retryCapture" },
        ]);
      }).pipe(
        Effect.provide(
          RecorderTest.layer({
            getRecordedActivitySummary: () => Effect.fail(failure),
          })
        )
      );
    }
  );

  it.effect(
    "keeps observations fresh when the same layer definition is acquired twice",
    () => {
      const layer = RecorderTest.layer({
        getCaptureStatus: Effect.succeed(status),
      });

      const probe = Effect.gen(function* () {
        const recorder = yield* Recorder;
        const control = yield* RecorderTest;
        assert.deepStrictEqual(yield* control.calls, []);
        yield* recorder.getCaptureStatus;

        return yield* control.calls;
      }).pipe(Effect.provide(layer));

      return Effect.gen(function* () {
        const first = yield* probe;
        const second = yield* probe;
        assert.deepStrictEqual(first, [{ method: "getCaptureStatus" }]);
        assert.deepStrictEqual(second, first);
      });
    }
  );

  it.effect(
    "records decoded transport payloads and retains transport error identity",
    () => {
      const failure = new RecorderTransportError({ cause: "offline" });

      return Effect.gen(function* () {
        const client = yield* RecorderConnection;
        const control = yield* RecorderConnectionTest;
        const operation = client.setCaptureEnabled({ enabled: true });
        assert.deepStrictEqual(yield* control.calls, []);

        yield* operation;
        assert.strictEqual(
          yield* client.getCaptureStatus().pipe(Effect.flip),
          failure
        );
        assert.deepStrictEqual(yield* control.calls, [
          { method: "setCaptureEnabled", payload: { enabled: true } },
          { method: "getCaptureStatus" },
        ]);
      }).pipe(
        Effect.provide(
          RecorderConnectionTest.layer({
            setCaptureEnabled: () => Effect.succeed(status),
            getCaptureStatus: () => Effect.fail(failure),
          })
        )
      );
    }
  );
});
