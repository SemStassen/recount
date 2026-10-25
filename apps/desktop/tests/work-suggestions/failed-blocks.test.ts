import { describe, expect, it } from "@effect/vitest";
import { WorkSuggestionError } from "@recount/app-ui/host";
import { WorkspaceId } from "@recount/kernel";
import { Effect, Layer, Result } from "effect";

import { WorkSuggestionGeneration } from "../../src/main/work-suggestions/ports.ts";
import { WorkSuggestionHost } from "../../src/main/work-suggestions/work-suggestion-host.ts";
import { dailyReviewStorageTempLayer } from "../harness/daily-review-storage.ts";

const hour = 60 * 60_000;

const request = {
  scope: "remaining" as const,
  workspaceId: WorkspaceId.make("01890a5d-ac96-774b-bcce-b302099a8057"),
  start: 0,
  end: 24 * hour,
  projects: [],
  activities: [],
};

describe("a block the classifier keeps failing on", () => {
  it.effect(
    "reports the failure twice, then keeps the block unclassified",
    () =>
      Effect.gen(function* () {
        const host = yield* WorkSuggestionHost;

        const runs = yield* Effect.forEach(
          ["first", "second", "third"],
          (runId) => host.generate({ ...request, runId }).pipe(Effect.result)
        );

        expect(
          runs.map((result) =>
            Result.isFailure(result)
              ? result.failure.reason
              : result.success.generation
          )
        ).toStrictEqual([
          "limitExceeded",
          "limitExceeded",
          { through: 3 * hour, unclassifiedBlocks: 1 },
        ]);
      }).pipe(
        Effect.provide(
          WorkSuggestionHost.layer.pipe(
            Layer.provide(
              Layer.succeed(WorkSuggestionGeneration, {
                generate: ({ runId, start }) =>
                  Effect.succeed({
                    runId,
                    start,
                    end: 3 * hour,
                    suggestions: [
                      {
                        id: `${runId}:0`,
                        start: hour,
                        end: 2 * hour,
                        projectId: null,
                        activityId: null,
                        evidence: [],
                        uncertainBoundaries: true,
                        unclassifiedBlocks: 1,
                      },
                    ],
                    observationCount: 1,
                    failure: new WorkSuggestionError({
                      reason: "limitExceeded",
                    }),
                  }),
              })
            ),
            Layer.provide(dailyReviewStorageTempLayer)
          )
        )
      )
  );
});
