import { assert, describe, it } from "@effect/vitest";
import type { ActivitySummaryQuery } from "@recount/interface/platform";
import {
  ScreenObservationFailedError,
  ScreenObservationHistoryUnavailableError,
} from "@recount/interface/platform";
import { Effect, Exit, Layer, Scope } from "effect";
import { expect, vi } from "vite-plus/test";

import { screenObservationIpc } from "../../src/desktop/bridge/screen-observation-ipc.ts";
import { MainWindow } from "../../src/desktop/main/main-window.ts";
import { DesktopIpcLayer } from "../../src/desktop/main/register-ipc.ts";
import type { IpcRegistration } from "../../src/desktop/main/register-ipc.ts";
import { TrackerConnection } from "../../src/shared/tracker-connection/client.ts";
import type { TrackerConnectionShape } from "../../src/shared/tracker-connection/client.ts";
import { TrackerTransportError } from "../../src/shared/tracker-connection/errors.ts";
import {
  activityQuery,
  encodedActivityQuery,
} from "../fixtures/activity-query.ts";
import { emptyActivitySummary } from "../fixtures/activity-summary.ts";

const pausedStatus = {
  capturePreference: "paused",
  screenpipeState: "stopped",
  historyAvailability: "unavailableWhilePaused",
} as const;

const makeRegistration = () => ({
  handle: vi.fn<IpcRegistration["handle"]>(),
  removeHandler: vi.fn<IpcRegistration["removeHandler"]>(),
});

const makeTracker = () =>
  ({
    getCaptureStatus: vi.fn<TrackerConnectionShape["getCaptureStatus"]>(
      (): Effect.Effect<typeof pausedStatus, TrackerTransportError> =>
        Effect.succeed(pausedStatus)
    ),
    setCapturePreference: vi.fn<TrackerConnectionShape["setCapturePreference"]>(
      (_payload: { preference: "enabled" | "paused" }) =>
        Effect.succeed(pausedStatus)
    ),

    retryScreenpipeStartup: () => Effect.succeed(pausedStatus),
    getActivitySummary: vi.fn<TrackerConnectionShape["getActivitySummary"]>(
      (_payload: { query: ActivitySummaryQuery }) =>
        Effect.succeed(emptyActivitySummary)
    ),
    shutdown: () => Effect.void,
  }) satisfies TrackerConnectionShape;

const dependencies = (tracker: TrackerConnectionShape) =>
  Layer.merge(
    Layer.succeed(TrackerConnection, tracker),
    Layer.succeed(MainWindow, {
      openOrFocus: Effect.void,
      isTrustedSender: (id) => id === 1,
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
          DesktopIpcLayer(registration).pipe(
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

    await Effect.runPromise(
      Layer.buildWithScope(
        DesktopIpcLayer(registration).pipe(
          Layer.provide(dependencies(tracker))
        ),
        scope
      )
    );

    const { calls } = registration.handle.mock;

    const status = calls.find(
      ([channel]) => channel === "screenObservation:getCaptureStatus"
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
      await expect(
        setPreference(untrusted, { preference: "enabled" })
      ).rejects.toThrow("main window");
      await expect(
        setPreference(trusted, { preference: "sometimes" })
      ).rejects.toThrow('Expected "enabled" | "paused"');
      await expect(
        getActivitySummary(trusted, { query: { start: 3 } })
      ).rejects.toThrow("string");

      await Promise.all(
        [
          {},
          { start: encodedActivityQuery.start },
          { end: encodedActivityQuery.end },
        ].map(async (query) => {
          await expect(getActivitySummary(trusted, { query })).rejects.toThrow(
            /start|end/u
          );
        })
      );

      await Promise.all(
        ["", "not-a-date", "2026-99-99T00:00:00Z"].flatMap((value) =>
          ["start", "end"].map(async (bound) => {
            await expect(
              getActivitySummary(trusted, {
                query: { ...encodedActivityQuery, [bound]: value },
              })
            ).rejects.toThrow("a valid UTC DateTime string");
          })
        )
      );

      assert.strictEqual(tracker.getActivitySummary.mock.calls.length, 0);
      assert.deepStrictEqual(
        await Effect.runPromise(
          screenObservationIpc.getCaptureStatus.decode(await status(trusted))
        ),
        pausedStatus
      );
      await setPreference(trusted, { preference: "enabled" });
      assert.deepStrictEqual(tracker.setCapturePreference.mock.calls.at(-1), [
        {
          preference: "enabled",
        },
      ]);
      await getActivitySummary(trusted, {
        query: encodedActivityQuery,
      });
      assert.deepStrictEqual(tracker.getActivitySummary.mock.calls.at(-1), [
        {
          query: activityQuery,
        },
      ]);
      tracker.getActivitySummary.mockReturnValueOnce(
        Effect.fail(
          new ScreenObservationHistoryUnavailableError({
            reason: "screenpipeFailed",
          })
        )
      );

      const historyFailure = await Effect.runPromise(
        screenObservationIpc.getActivitySummary
          .decode(
            await getActivitySummary(trusted, {
              query: encodedActivityQuery,
            })
          )
          .pipe(Effect.flip)
      );

      assert.ok(
        historyFailure instanceof ScreenObservationHistoryUnavailableError
      );
      assert.strictEqual(historyFailure.reason, "screenpipeFailed");
      tracker.getCaptureStatus.mockReturnValueOnce(
        Effect.fail(new TrackerTransportError({ cause: "disconnected" }))
      );

      const statusFailure = await Effect.runPromise(
        screenObservationIpc.getCaptureStatus
          .decode(await status(trusted))
          .pipe(Effect.flip)
      );

      assert.ok(statusFailure instanceof ScreenObservationFailedError);
    } finally {
      await Effect.runPromise(Scope.close(scope, Exit.void));
      assert.deepStrictEqual(
        new Set(
          registration.removeHandler.mock.calls.map(([channel]) => channel)
        ),
        new Set([
          "screenObservation:getActivitySummary",
          "screenObservation:getCaptureStatus",
          "screenObservation:retryScreenpipeStartup",
          "screenObservation:setCapturePreference",
        ])
      );
    }
  });
});
