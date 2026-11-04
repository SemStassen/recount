import { describe, expect, it } from "@effect/vitest";
import { Effect, Fiber } from "effect";
import { TestClock } from "effect/testing";

import { ScreenpipeClient } from "./client.ts";
import type { ScreenpipeHealth } from "./client.ts";
import type { ScreenpipeError } from "./errors.ts";
import { acquireScreenpipeHealthObservation } from "./health-observation.ts";

// The sampler reads only health. Any other request is a test bug.
const unused = Effect.die(
  new Error("The health sampler made another request.")
);

const healthOnlyClient = (
  getHealth: Effect.Effect<ScreenpipeHealth, ScreenpipeError>
) =>
  ScreenpipeClient.of({
    getHealth,
    setCaptureEnabled: () => unused,
    checkHistoryReady: unused,
    checkCaptureReady: unused,
    getRecordedActivityEvidence: () => unused,
    getRecordedActivitySummary: () => unused,
  });

const observeCaptureHealth = Effect.fnUntraced(
  function* (
    getHealth: Effect.Effect<ScreenpipeHealth, ScreenpipeError>,
    ...args: Parameters<typeof acquireScreenpipeHealthObservation>
  ) {
    const health = yield* acquireScreenpipeHealthObservation(...args);
    yield* health.waitForFailure.pipe(Effect.forkScoped);
    const capture = yield* health.observeCapture;

    return yield* capture.waitForFailure;
  },
  (effect, getHealth) =>
    effect.pipe(
      Effect.scoped,
      Effect.provideService(ScreenpipeClient, healthOnlyClient(getHealth))
    )
);

describe("Screenpipe health observation", () => {
  it.effect(
    "requires consecutive failures and resets the count after recovery",
    () =>
      Effect.gen(function* () {
        const frames = ["stale", "stale", "ok", "stale", "stale", "stale"];
        let checks = 0;
        const events: Array<string> = [];

        const observation = yield* observeCaptureHealth(
          Effect.sync(() => {
            const frame = frames[checks] ?? "ok";
            checks += 1;

            return { frame_status: frame, vision_db_write_stalled: false };
          }),
          (event) =>
            Effect.sync(() => {
              events.push(event.reason ?? event.event);
            })
        ).pipe(Effect.forkChild);

        yield* TestClock.adjust("50 seconds");
        expect(checks).toBe(5);
        expect(events).toStrictEqual([
          "captureUnhealthy",
          "captureUnhealthy",
          "healthRecovered",
          "captureUnhealthy",
          "captureUnhealthy",
        ]);
        yield* TestClock.adjust("10 seconds");

        const observationError = yield* Fiber.join(observation).pipe(
          Effect.flip
        );

        expect(observationError).toMatchObject({
          reason: "captureUnhealthy",
        });
      })
  );

  it.effect("bounds hanging checks and cancels them with the session", () =>
    Effect.gen(function* () {
      let started = 0;
      let stopped = 0;

      const check = Effect.acquireUseRelease(
        Effect.sync(() => {
          started += 1;
        }),
        () => Effect.never,
        () =>
          Effect.sync(() => {
            stopped += 1;
          })
      );

      const observation = yield* acquireScreenpipeHealthObservation(
        () => Effect.void
      ).pipe(
        Effect.flatMap((health) => health.waitForFailure),
        Effect.scoped,
        Effect.provideService(ScreenpipeClient, healthOnlyClient(check)),
        Effect.forkChild
      );

      yield* TestClock.adjust("45 seconds");
      const observationError = yield* Fiber.join(observation).pipe(Effect.flip);
      expect(observationError).toMatchObject({
        reason: "healthTimeout",
      });
      expect(started).toBe(3);
      expect(stopped).toBe(3);

      const cancelled = yield* acquireScreenpipeHealthObservation(
        () => Effect.void
      ).pipe(
        Effect.flatMap((health) => health.waitForFailure),
        Effect.scoped,
        Effect.provideService(ScreenpipeClient, healthOnlyClient(check)),
        Effect.forkChild
      );

      yield* TestClock.adjust("10 seconds");
      yield* Fiber.interrupt(cancelled);
      yield* TestClock.adjust("1 minute");
      expect(started).toBe(4);
      expect(stopped).toBe(4);
    })
  );
});
