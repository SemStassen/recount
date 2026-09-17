import { assert, describe, it } from "@effect/vitest";
import {
  ScreenObservationFailedError,
  ScreenObservationHistoryUnavailableError,
} from "@recount/interface/platform";
import { Context, Effect, Exit, Layer, Scope } from "effect";
import { expect, vi } from "vite-plus/test";

import type { IpcRegistration } from "../../src/app/ipc-registration.ts";
import { DesktopIpc } from "../../src/app/ipc.ts";
import { MainWindow } from "../../src/app/main-window.ts";
import { screenObservationIpc } from "../../src/app/screen-observation/ipc-contract.ts";
import {
  TrackerConnection,
  TrackerTransportError,
} from "../../src/connection/client.ts";
import type { TrackerConnectionShape } from "../../src/connection/client.ts";

const pausedStatus = {
  capturePreference: "paused",
  authorization: "signedOut",
  collector: "stopped",
  historyAvailability: "unauthorized",
} as const;

const makeRegistration = () => ({
  handle: vi.fn<IpcRegistration["handle"]>(),
  removeHandler: vi.fn<IpcRegistration["removeHandler"]>(),
});

const makeTracker = () =>
  ({
    getStatus: vi.fn<TrackerConnectionShape["getStatus"]>(
      (): Effect.Effect<typeof pausedStatus, TrackerTransportError> =>
        Effect.succeed(pausedStatus)
    ),
    setCapturePreference: vi.fn<TrackerConnectionShape["setCapturePreference"]>(
      (_payload: { preference: "enabled" | "paused" }) =>
        Effect.succeed(pausedStatus)
    ),
    syncSession: () => Effect.succeed(pausedStatus),
    retryCapture: () => Effect.succeed(pausedStatus),
    getActivitySummary: vi.fn<TrackerConnectionShape["getActivitySummary"]>(
      (_payload: { query: { start?: string; end?: string } }) =>
        Effect.succeed({ apps: [] })
    ),
    shutdown: () => Effect.void,
  }) satisfies TrackerConnectionShape;

const dependencies = (tracker: TrackerConnectionShape) =>
  Layer.merge(
    Layer.succeed(TrackerConnection, tracker),
    Layer.succeed(MainWindow, {
      open: Effect.void,
      hasWindow: Effect.succeed(true),
      isTrustedSender: (id) => Effect.succeed(id === 1),
    })
  );

describe("desktop IPC", () => {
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
          DesktopIpc.layer(registration).pipe(
            Layer.provide(dependencies(makeTracker()))
          )
        )
      ).pipe(Effect.exit);

      assert.strictEqual(result._tag, "Failure");
      assert.deepStrictEqual(registration.removeHandler.mock.calls, [
        ["screenObservation:getActivitySummary"],
      ]);
    })
  );

  it("validates callers and payloads, proxies requests, and unregisters handlers", async () => {
    const tracker = makeTracker();
    const registration = makeRegistration();
    const scope = Scope.makeUnsafe();

    const context = await Effect.runPromise(
      Layer.buildWithScope(
        DesktopIpc.layer(registration).pipe(
          Layer.provide(dependencies(tracker))
        ),
        scope
      )
    );

    const ipc = Context.get(context, DesktopIpc);
    const { calls } = registration.handle.mock;

    const status = calls.find(
      ([channel]) => channel === "screenObservation:getStatus"
    )?.[1];

    const setPreference = calls.find(
      ([channel]) => channel === "screenObservation:setCapturePreference"
    )?.[1];

    const getActivitySummary = calls.find(
      ([channel]) => channel === "screenObservation:getActivitySummary"
    )?.[1];

    assert.ok(status);
    assert.ok(setPreference);
    assert.ok(getActivitySummary);

    const trusted = { sender: { id: 1 } };
    const untrusted = { sender: { id: 2 } };

    try {
      await expect(status(untrusted)).rejects.toThrow("main window");
      await expect(setPreference(untrusted, "enabled")).rejects.toThrow(
        "main window"
      );
      await expect(setPreference(trusted, "sometimes")).rejects.toThrow(
        'Expected "enabled" | "paused"'
      );
      await expect(getActivitySummary(trusted, { start: 3 })).rejects.toThrow(
        "string"
      );
      assert.deepStrictEqual(
        await Effect.runPromise(
          screenObservationIpc.getStatus.decode(await status(trusted))
        ),
        pausedStatus
      );
      await setPreference(trusted, "enabled");
      assert.deepStrictEqual(tracker.setCapturePreference.mock.calls.at(-1), [
        {
          preference: "enabled",
        },
      ]);
      await getActivitySummary(trusted, {
        start: "2026-06-09T12:00:00Z",
      });
      assert.deepStrictEqual(tracker.getActivitySummary.mock.calls.at(-1), [
        {
          query: { start: "2026-06-09T12:00:00Z" },
        },
      ]);
      tracker.getActivitySummary.mockReturnValueOnce(
        Effect.fail(
          new ScreenObservationHistoryUnavailableError({
            reason: "collectorFailed",
          })
        )
      );

      const historyFailure = await Effect.runPromise(
        screenObservationIpc.getActivitySummary
          .decode(await getActivitySummary(trusted, {}))
          .pipe(Effect.flip)
      );

      assert.ok(
        historyFailure instanceof ScreenObservationHistoryUnavailableError
      );
      assert.strictEqual(historyFailure.reason, "collectorFailed");
      tracker.getStatus.mockReturnValueOnce(
        Effect.fail(new TrackerTransportError({ cause: "disconnected" }))
      );

      const statusFailure = await Effect.runPromise(
        screenObservationIpc.getStatus
          .decode(await status(trusted))
          .pipe(Effect.flip)
      );

      assert.ok(statusFailure instanceof ScreenObservationFailedError);
    } finally {
      await Effect.runPromise(ipc.stop);
      await Effect.runPromise(Scope.close(scope, Exit.void));
      assert.deepStrictEqual(
        registration.removeHandler.mock.calls.map(([channel]) => channel),
        [
          "screenObservation:getActivitySummary",
          "screenObservation:getStatus",
          "screenObservation:retryCapture",
          "screenObservation:setCapturePreference",
          "screenObservation:syncSession",
        ]
      );
    }
  });
});
