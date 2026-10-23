import { describe, expect, it } from "@effect/vitest";
import { Effect, Fiber } from "effect";
import { TestClock } from "effect/testing";

import { acquireScreenpipeHealthObservation } from "./health-observation.ts";

const observeCaptureHealth = (
  ...args: Parameters<typeof acquireScreenpipeHealthObservation>
) =>
  Effect.gen(function* () {
    const health = yield* acquireScreenpipeHealthObservation(...args);
    yield* health.waitForFailure.pipe(Effect.forkScoped);
    const capture = yield* health.observeCapture;

    return yield* capture.waitForFailure;
  }).pipe(Effect.scoped);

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
        expect(yield* Fiber.join(observation).pipe(Effect.flip)).toMatchObject({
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
        check,
        () => Effect.void
      ).pipe(
        Effect.flatMap((health) => health.waitForFailure),
        Effect.scoped,
        Effect.forkChild
      );

      yield* TestClock.adjust("45 seconds");
      expect(yield* Fiber.join(observation).pipe(Effect.flip)).toMatchObject({
        reason: "healthTimeout",
      });
      expect(started).toBe(3);
      expect(stopped).toBe(3);

      const cancelled = yield* acquireScreenpipeHealthObservation(
        check,
        () => Effect.void
      ).pipe(
        Effect.flatMap((health) => health.waitForFailure),
        Effect.scoped,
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
