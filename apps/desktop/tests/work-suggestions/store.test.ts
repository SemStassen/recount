import { describe, expect, it } from "@effect/vitest";
import type { ReviewedWorkSuggestion } from "@recount/app-ui/host";
import { TimeEntryId, WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";

import { WorkSuggestionStore } from "../../src/main/work-suggestions/work-suggestion-store.ts";
import { applyReview } from "../../src/main/work-suggestions/work-suggestion-timeline.ts";
import { dailyReviewStorageTempLayer } from "../harness/daily-review-storage.ts";

const workspaceId = WorkspaceId.make("01890a5d-ac96-774b-bcce-b302099a8057");

const at = (instant: string) => Date.parse(instant);

const amsterdamDay = {
  start: at("2026-10-01T22:00:00Z"),
  end: at("2026-10-02T22:00:00Z"),
};

const utcDay = {
  start: at("2026-10-02T00:00:00Z"),
  end: at("2026-10-03T00:00:00Z"),
};

const acrossUtcMidnight: ReviewedWorkSuggestion = {
  id: "a",
  start: at("2026-10-01T23:30:00Z"),
  end: at("2026-10-02T00:30:00Z"),
  projectId: null,
  activityId: null,
  evidence: [],
  uncertainBoundaries: false,
  status: { kind: "pending" },
};

describe("work suggestion store", () => {
  it.effect(
    "shows a decision made on one zone's day on another zone's day",
    () =>
      Effect.gen(function* () {
        const store = yield* WorkSuggestionStore;

        yield* store.update(workspaceId, amsterdamDay, (timeline) => ({
          ...timeline,
          suggestions: [acrossUtcMidnight],
        }));

        yield* store.update(workspaceId, utcDay, (timeline) =>
          applyReview(
            timeline,
            utcDay,
            {
              kind: "accepted",
              suggestionId: "a",
              timeEntryId: TimeEntryId.make(
                "00000000-0000-7000-8000-000000000301"
              ),
              edited: false,
            },
            at("2026-10-02T18:00:00Z")
          )
        );

        expect(
          (yield* store.read(workspaceId, amsterdamDay)).suggestions
        ).toMatchObject([{ id: "a", status: { kind: "accepted" } }]);
      }).pipe(Effect.provide(dailyReviewStorageTempLayer))
  );
});
