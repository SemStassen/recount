import { describe, expect, it } from "@effect/vitest";
import { WorkspaceId } from "@recount/kernel";
import { Context, DateTime, Effect, Fiber, Latch, Layer } from "effect";

import { WorkSuggestionGeneration } from "../../src/main/work-suggestions/ports.ts";
import { WorkSuggestionHost } from "../../src/main/work-suggestions/work-suggestion-host.ts";
import { dailyReviewStorageTempLayer } from "../harness/daily-review-storage.ts";

const request = {
  runId: "first",
  scope: "day" as const,
  workspaceId: WorkspaceId.make("01890a5d-ac96-774b-bcce-b302099a8057"),
  period: { start: DateTime.makeUnsafe(0), end: DateTime.makeUnsafe(60_000) },
  projects: [],
  activities: [],
};

describe("work suggestion cancellation", () => {
  it.effect(
    "cancel stops generation, and a new run starts only after the old one cleaned up",
    () =>
      Effect.gen(function* () {
        const generating = yield* Latch.make();
        const cleaningUp = yield* Latch.make();
        const finishCleanup = yield* Latch.make();
        let runs = 0;

        const context = yield* Layer.build(
          WorkSuggestionHost.layer.pipe(
            Layer.provide(
              Layer.succeed(WorkSuggestionGeneration, {
                generate: ({ period }) =>
                  Effect.suspend(() => {
                    runs += 1;

                    if (runs === 1) {
                      return generating.open.pipe(
                        Effect.andThen(Effect.never),
                        Effect.ensuring(
                          cleaningUp.open.pipe(
                            Effect.andThen(finishCleanup.await)
                          )
                        )
                      );
                    }

                    return Effect.succeed({
                      end: period.end,
                      suggestions: [],
                    });
                  }),
              })
            ),
            Layer.provide(dailyReviewStorageTempLayer)
          )
        );

        const host = Context.get(context, WorkSuggestionHost);

        const first = yield* host.generate(request).pipe(Effect.forkChild);
        yield* generating.await;

        const cancelling = yield* host
          .cancel(request.runId)
          .pipe(Effect.forkChild);

        yield* cleaningUp.await;

        const earlyError = yield* host
          .generate({ ...request, runId: "early" })
          .pipe(Effect.flip);

        expect(earlyError).toMatchObject({ reason: "busy" });
        expect(cancelling.pollUnsafe()).toBeUndefined();

        yield* finishCleanup.open;
        yield* Fiber.join(cancelling);
        const firstError = yield* Fiber.join(first).pipe(Effect.flip);
        expect(firstError).toMatchObject({
          reason: "cancelled",
        });
        expect(
          (yield* host.generate({ ...request, runId: "next" })).through
        ).not.toBeNull();
        expect(runs).toBe(2);
      })
  );
});
