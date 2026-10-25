import { describe, expect, it } from "@effect/vitest";
import { WorkSuggestionError } from "@recount/app-ui/host";
import { WorkspaceId } from "@recount/kernel";
import { Effect, Layer } from "effect";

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

describe("a run the classifier failed on throughout", () => {
  it.effect("reports why and stores nothing, so the next run tries again", () =>
    Effect.gen(function* () {
      const host = yield* WorkSuggestionHost;

      const failure = yield* host
        .generate({ ...request, runId: "run" })
        .pipe(Effect.flip);

      expect(failure.reason).toBe("limitExceeded");
      expect((yield* host.listForDay(request)).through).toBeNull();
    }).pipe(
      Effect.provide(
        WorkSuggestionHost.layer.pipe(
          Layer.provide(
            Layer.succeed(WorkSuggestionGeneration, {
              generate: () =>
                Effect.succeed({
                  end: 3 * hour,
                  suggestions: [
                    {
                      id: "run:0",
                      start: hour,
                      end: 2 * hour,
                      projectId: null,
                      activityId: null,
                      evidence: [],
                    },
                  ],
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
