import { assert, describe, it } from "@effect/vitest";
import type { RecordedActivitySummaryQuery } from "@recount/interface/platform";
import {
  RecordedActivityFailedError,
  RecordedActivityHistoryUnavailableError,
} from "@recount/interface/platform";
import {
  Config,
  ConfigProvider,
  Deferred,
  Effect,
  Exit,
  Layer,
  Scope,
} from "effect";
import { expect, vi } from "vite-plus/test";

import { applicationIpc } from "../../src/application/bridge/application-bridge.ts";
import { MainWindow } from "../../src/application/main/main-window.ts";
import { ApplicationIpcLayer } from "../../src/application/main/register-ipc.ts";
import { WorkSuggestionHost } from "../../src/application/main/work-suggestions/host.ts";
import {
  RecorderConnection,
  RecorderTransportError,
} from "../../src/shared/recorder-connection/client.ts";
import type { RecorderConnectionShape } from "../../src/shared/recorder-connection/client.ts";
import {
  recordedActivityQuery,
  encodedRecordedActivityQuery,
} from "../fixtures/recorded-activity-query.ts";
import { emptyRecordedActivitySummary } from "../fixtures/recorded-activity-summary.ts";

const { recordedActivity: recordedActivityIpc } = applicationIpc;

const disabledStatus = {
  captureEnabled: false,
  captureState: "stopped",
  historyAvailability: "unavailableWhileDisabled",
} as const;

type IpcRegistration = Parameters<typeof ApplicationIpcLayer>[0];

const makeRegistration = () => ({
  handle: vi.fn<IpcRegistration["handle"]>(),
  removeHandler: vi.fn<IpcRegistration["removeHandler"]>(),
});

const makeRecorder = () =>
  ({
    getCaptureStatus: vi.fn<RecorderConnectionShape["getCaptureStatus"]>(
      (): Effect.Effect<typeof disabledStatus, RecorderTransportError> =>
        Effect.succeed(disabledStatus)
    ),
    setCaptureEnabled: vi.fn<RecorderConnectionShape["setCaptureEnabled"]>(
      (_payload: { enabled: boolean }) => Effect.succeed(disabledStatus)
    ),

    retryCapture: () => Effect.succeed(disabledStatus),
    getRecordedActivitySummary: vi.fn<
      RecorderConnectionShape["getRecordedActivitySummary"]
    >((_payload: { query: RecordedActivitySummaryQuery }) =>
      Effect.succeed(emptyRecordedActivitySummary)
    ),
    getRecordedActivityEvidence: () => Effect.die("unused"),
  }) satisfies RecorderConnectionShape;

const dependencies = (recorder: RecorderConnectionShape) =>
  Layer.mergeAll(
    Layer.succeed(WorkSuggestionHost, {
      generate: () => Effect.die("unused"),
      progress: () => Effect.die("unused"),
      cancel: () => Effect.void,
    }),
    Layer.succeed(RecorderConnection, recorder),
    Layer.succeed(MainWindow, {
      openOrFocus: Effect.void,
      isTrustedSender: (id) => id === 1,
    })
  );

describe("desktop IPC", () => {
  it("inherits process configuration and interrupts in-flight requests when its scope closes", async () => {
    const entered = Deferred.makeUnsafe<boolean>();
    const recorder = makeRecorder();
    const registration = makeRegistration();
    const scope = Scope.makeUnsafe();
    let configured: string | undefined;
    let hasBeenInterrupted = false;
    recorder.getCaptureStatus.mockReturnValue(
      Config.String("IPC_TEST_CONTEXT").pipe(
        Effect.orDie,
        Effect.tap((value) =>
          Effect.sync(() => {
            configured = value;
          })
        ),
        Effect.andThen(Deferred.succeed(entered, true)),
        Effect.andThen(Effect.never),
        Effect.onInterrupt(() =>
          Effect.sync(() => {
            hasBeenInterrupted = true;
          })
        )
      )
    );

    await Effect.runPromise(
      Layer.buildWithScope(
        ApplicationIpcLayer(registration).pipe(
          Layer.provide(dependencies(recorder)),
          Layer.provide(
            ConfigProvider.layer(
              ConfigProvider.fromUnknown({ IPC_TEST_CONTEXT: "process-owned" })
            )
          )
        ),
        scope
      )
    );

    const status = registration.handle.mock.calls.find(
      ([channel]) => channel === "recordedActivity:getCaptureStatus"
    )?.[1];

    assert.ok(status);
    const response = status({ sender: { id: 1 } });

    const rejected = response.then(
      () => false,
      () => true
    );

    try {
      await Effect.runPromise(Deferred.await(entered));
      assert.strictEqual(configured, "process-owned");
    } finally {
      await Effect.runPromise(Scope.close(scope, Exit.void));
    }

    assert.isTrue(await rejected);
    assert.isTrue(hasBeenInterrupted);
    await expect(status({ sender: { id: 1 } })).rejects.toThrow(/interrupt/iu);
  });

  it.effect("unregisters acquired handlers if layer construction fails", () =>
    Effect.gen(function* () {
      const failure = new Error("registration failed");
      const registration = makeRegistration();

      registration.handle
        .mockImplementationOnce(() => {})
        .mockImplementationOnce(() => {
          throw failure;
        });

      const result = yield* Effect.scoped(
        Layer.build(
          ApplicationIpcLayer(registration).pipe(
            Layer.provide(dependencies(makeRecorder()))
          )
        )
      ).pipe(Effect.exit);

      assert.strictEqual(result._tag, "Failure");
      assert.deepStrictEqual(registration.removeHandler.mock.calls, [
        ["recordedActivity:getRecordedActivitySummary"],
      ]);
    })
  );

  it("validates callers and payloads, proxies requests, and unregisters handlers", async () => {
    const recorder = makeRecorder();
    const registration = makeRegistration();
    const scope = Scope.makeUnsafe();

    await Effect.runPromise(
      Layer.buildWithScope(
        ApplicationIpcLayer(registration).pipe(
          Layer.provide(dependencies(recorder))
        ),
        scope
      )
    );

    const { calls } = registration.handle.mock;

    const status = calls.find(
      ([channel]) => channel === "recordedActivity:getCaptureStatus"
    )?.[1];

    const setEnabled = calls.find(
      ([channel]) => channel === "recordedActivity:setCaptureEnabled"
    )?.[1];

    const getRecordedActivitySummary = calls.find(
      ([channel]) => channel === "recordedActivity:getRecordedActivitySummary"
    )?.[1];

    assert.ok(status);
    assert.ok(setEnabled);
    assert.ok(getRecordedActivitySummary);

    const trusted = { sender: { id: 1 } };
    const untrusted = { sender: { id: 2 } };

    try {
      await expect(status(untrusted)).rejects.toThrow("main window");
      await expect(setEnabled(untrusted, { enabled: true })).rejects.toThrow(
        "main window"
      );
      await expect(
        setEnabled(trusted, { enabled: "sometimes" })
      ).rejects.toThrow("Expected boolean");
      await expect(
        getRecordedActivitySummary(trusted, { query: { start: 3 } })
      ).rejects.toThrow("string");

      await expect(
        getRecordedActivitySummary(trusted, {
          query: { start: encodedRecordedActivityQuery.start },
        })
      ).rejects.toThrow("end");

      await Promise.all(
        ["start", "end"].map(async (bound) => {
          await expect(
            getRecordedActivitySummary(trusted, {
              query: { ...encodedRecordedActivityQuery, [bound]: "not-a-date" },
            })
          ).rejects.toThrow("a valid UTC DateTime string");
        })
      );

      assert.strictEqual(
        recorder.getRecordedActivitySummary.mock.calls.length,
        0
      );
      assert.deepStrictEqual(
        await Effect.runPromise(
          recordedActivityIpc.getCaptureStatus.decode(await status(trusted))
        ),
        disabledStatus
      );
      await setEnabled(trusted, { enabled: true });
      assert.deepStrictEqual(recorder.setCaptureEnabled.mock.calls.at(-1), [
        {
          enabled: true,
        },
      ]);
      await getRecordedActivitySummary(trusted, {
        query: encodedRecordedActivityQuery,
      });
      assert.deepStrictEqual(
        recorder.getRecordedActivitySummary.mock.calls.at(-1),
        [
          {
            query: recordedActivityQuery,
          },
        ]
      );
      recorder.getRecordedActivitySummary.mockReturnValueOnce(
        Effect.fail(
          new RecordedActivityHistoryUnavailableError({
            reason: "captureUnavailable",
          })
        )
      );

      const historyFailure = await Effect.runPromise(
        recordedActivityIpc.getRecordedActivitySummary
          .decode(
            await getRecordedActivitySummary(trusted, {
              query: encodedRecordedActivityQuery,
            })
          )
          .pipe(Effect.flip)
      );

      assert.ok(
        historyFailure instanceof RecordedActivityHistoryUnavailableError
      );
      assert.strictEqual(historyFailure.reason, "captureUnavailable");
      recorder.getCaptureStatus.mockReturnValueOnce(
        Effect.fail(new RecorderTransportError({ cause: "disconnected" }))
      );

      const statusFailure = await Effect.runPromise(
        recordedActivityIpc.getCaptureStatus
          .decode(await status(trusted))
          .pipe(Effect.flip)
      );

      assert.ok(statusFailure instanceof RecordedActivityFailedError);
    } finally {
      await Effect.runPromise(Scope.close(scope, Exit.void));
      assert.deepStrictEqual(
        new Set(
          registration.removeHandler.mock.calls.map(([channel]) => channel)
        ),
        new Set([
          "recordedActivity:getRecordedActivitySummary",
          "recordedActivity:getCaptureStatus",
          "recordedActivity:retryCapture",
          "recordedActivity:setCaptureEnabled",
          "workSuggestions:generate",
          "workSuggestions:progress",
          "workSuggestions:cancel",
        ])
      );
    }
  });
});
