import { assert, describe, expect, it } from "@effect/vitest";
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
import { vi } from "vite-plus/test";

import { applicationIpc } from "../../src/application/bridge/application-bridge.ts";
import { ApplicationIpcLayer } from "../../src/application/main/register-ipc.ts";
import { RecorderTransportError } from "../../src/shared/recorder-connection/client.ts";
import type { RecorderConnectionShape } from "../../src/shared/recorder-connection/client.ts";
import {
  recordedActivityQuery,
  encodedRecordedActivityQuery,
} from "../fixtures/recorded-activity-query.ts";
import { emptyRecordedActivitySummary } from "../fixtures/recorded-activity-summary.ts";
import { mainWindowStubLayer } from "../services/main-window.ts";
import { RecorderConnectionSpy } from "../services/recorder-connection.ts";
import { workSuggestionHostStubLayer } from "../services/work-suggestion-host.ts";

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
    getCaptureStatus: vi.fn<RecorderConnectionShape["getCaptureStatus"]>(() =>
      Effect.succeed(disabledStatus)
    ),
    setCaptureEnabled: vi.fn<RecorderConnectionShape["setCaptureEnabled"]>(() =>
      Effect.succeed(disabledStatus)
    ),

    getRecordedActivitySummary: vi.fn<
      RecorderConnectionShape["getRecordedActivitySummary"]
    >(() => Effect.succeed(emptyRecordedActivitySummary)),
  }) satisfies Partial<RecorderConnectionShape>;

const dependencies = (recorder: Partial<RecorderConnectionShape>) =>
  Layer.mergeAll(
    workSuggestionHostStubLayer(),
    RecorderConnectionSpy.layer(recorder),
    mainWindowStubLayer({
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

    try {
      await Effect.runPromise(
        Layer.buildWithScope(
          ApplicationIpcLayer(registration).pipe(
            Layer.provide(dependencies(recorder)),
            Layer.provide(
              ConfigProvider.layer(
                ConfigProvider.fromUnknown({
                  IPC_TEST_CONTEXT: "process-owned",
                })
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

      await Effect.runPromise(Deferred.await(entered));
      expect(configured).toBe("process-owned");
      await Effect.runPromise(Scope.close(scope, Exit.void));

      await expect(rejected).resolves.toBe(true);
      expect(hasBeenInterrupted).toBe(true);
      await expect(status({ sender: { id: 1 } })).rejects.toThrow(
        /interrupt/iu
      );
    } finally {
      await Effect.runPromise(Scope.close(scope, Exit.void));
    }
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

      expect(result._tag).toBe("Failure");
      expect(registration.removeHandler.mock.calls).toStrictEqual(
        registration.handle.mock.calls.slice(0, 1).map(([channel]) => [channel])
      );
    })
  );

  it("validates callers and payloads, proxies requests, and unregisters handlers", async () => {
    const recorder = makeRecorder();
    const registration = makeRegistration();
    const scope = Scope.makeUnsafe();

    try {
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

      expect(recorder.getRecordedActivitySummary).toHaveBeenCalledTimes(0);
      await expect(
        Effect.runPromise(
          recordedActivityIpc.getCaptureStatus.decode(await status(trusted))
        )
      ).resolves.toStrictEqual(disabledStatus);
      await setEnabled(trusted, { enabled: true });
      expect(recorder.setCaptureEnabled.mock.calls.at(-1)).toStrictEqual([
        {
          enabled: true,
        },
      ]);
      await getRecordedActivitySummary(trusted, {
        query: encodedRecordedActivityQuery,
      });
      expect(
        recorder.getRecordedActivitySummary.mock.calls.at(-1)
      ).toStrictEqual([
        {
          query: recordedActivityQuery,
        },
      ]);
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
      expect(historyFailure.reason).toBe("captureUnavailable");
      recorder.getCaptureStatus.mockReturnValueOnce(
        Effect.fail(new RecorderTransportError({ cause: "disconnected" }))
      );

      const statusFailure = await Effect.runPromise(
        recordedActivityIpc.getCaptureStatus
          .decode(await status(trusted))
          .pipe(Effect.flip)
      );

      expect(statusFailure).toBeInstanceOf(RecordedActivityFailedError);
    } finally {
      await Effect.runPromise(Scope.close(scope, Exit.void));
    }

    expect(
      registration.removeHandler.mock.calls
        .map(([channel]) => channel)
        .toSorted()
    ).toStrictEqual(
      registration.handle.mock.calls.map(([channel]) => channel).toSorted()
    );
  });
});
