import { describe, expect, it } from "@effect/vitest";
import { WorkspaceId } from "@recount/kernel";
import { Context, Deferred, Effect, Fiber, Layer } from "effect";

import { WorkSuggestionGeneration } from "../../src/main/work-suggestions/ports.ts";
import { WorkSuggestionHost } from "../../src/main/work-suggestions/work-suggestion-host.ts";
import { dailyReviewStorageTempLayer } from "../harness/daily-review-storage.ts";

const request = {
  runId: "first",
  scope: "day" as const,
  workspaceId: WorkspaceId.make("01890a5d-ac96-774b-bcce-b302099a8057"),
  start: 0,
  end: 60_000,
  projects: [],
  activities: [],
};

describe("work suggestion cancellation", () => {
  it.effect(
    "cancel stops generation, and a new run starts only after the old one cleaned up",
    () =>
      Effect.gen(function* () {
        const generating = yield* Deferred.make<boolean>();
        const cleaningUp = yield* Deferred.make<boolean>();
        const finishCleanup = yield* Deferred.make<boolean>();
        let runs = 0;

        const host = Context.get(
          yield* Layer.build(
            WorkSuggestionHost.layer.pipe(
              Layer.provide(
                Layer.succeed(WorkSuggestionGeneration, {
                  generate: ({ runId, start, end }) =>
                    Effect.suspend(() => {
                      runs += 1;

                      return runs === 1
                        ? Deferred.succeed(generating, true).pipe(
                            Effect.andThen(Effect.never),
                            Effect.ensuring(
                              Deferred.succeed(cleaningUp, true).pipe(
                                Effect.andThen(Deferred.await(finishCleanup))
                              )
                            )
                          )
                        : Effect.succeed({
                            runId,
                            start,
                            end,
                            suggestions: [],
                            observationCount: 0,
                            failure: null,
                          });
                    }),
                })
              ),
              Layer.provide(dailyReviewStorageTempLayer)
            )
          ),
          WorkSuggestionHost
        );

        const first = yield* host.generate(request).pipe(Effect.forkChild);
        yield* Deferred.await(generating);

        const cancelling = yield* host
          .cancel(request.runId)
          .pipe(Effect.forkChild);

        yield* Deferred.await(cleaningUp);

        expect(
          yield* host.generate({ ...request, runId: "early" }).pipe(Effect.flip)
        ).toMatchObject({ reason: "busy" });
        expect(cancelling.pollUnsafe()).toBeUndefined();

        yield* Deferred.succeed(finishCleanup, true);
        yield* Fiber.join(cancelling);
        expect(yield* Fiber.join(first).pipe(Effect.flip)).toMatchObject({
          reason: "cancelled",
        });
        expect(
          (yield* host.generate({ ...request, runId: "next" })).generation
        ).not.toBeNull();
        expect(runs).toBe(2);
      })
  );
});
