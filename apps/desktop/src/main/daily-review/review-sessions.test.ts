import { describe, expect, it } from "@effect/vitest";
import type { WorkSuggestionReview } from "@recount/app-ui/host";
import { TimeEntryId, WorkspaceId } from "@recount/kernel";

import { reviewSessions } from "./review-sessions.ts";

const workspaceId = WorkspaceId.make("01890a5d-ac96-774b-bcce-b302099a8057");

const timeEntryId = TimeEntryId.make("00000000-0000-7000-8000-000000000301");

const day = (start: number) => ({ start, end: start + 86_400_000 });

const logOf = (
  start: number,
  steps: Array<readonly [number, WorkSuggestionReview]>
) => steps.map(([at, review]) => ({ at, day: day(start), review }));

const accept = (isEdited: boolean): WorkSuggestionReview => ({
  kind: "accepted",
  suggestionId: "a",
  timeEntryId,
  edited: isEdited,
});

describe("review sessions", () => {
  it("reads sittings from openings and drops openings without steps", () => {
    const sessions = reviewSessions([
      {
        workspaceId,
        reviewLog: logOf(0, [
          [10, { kind: "opened" }],
          [20, accept(false)],
          [30, accept(true)],
          [40, { kind: "dismissed", suggestionId: "b" }],
          [50, { kind: "opened" }],
          [60, { kind: "opened" }],
          [70, accept(false)],
        ]),
      },
    ]);

    expect(
      sessions.map(
        ({ startedAt, endedAt, accepted, acceptedWithEdits, dismissed }) => [
          startedAt,
          endedAt,
          accepted,
          acceptedWithEdits,
          dismissed,
        ]
      )
    ).toStrictEqual([
      [60, 70, 1, 0, 0],
      [10, 40, 1, 1, 1],
    ]);
  });

  it("keeps the ten most recent sittings across days", () => {
    const reviewLog = Array.from({ length: 12 }, (_, index) =>
      logOf(index * 86_400_000, [
        [index * 100, { kind: "opened" }],
        [index * 100 + 1, accept(false)],
      ])
    ).flat();

    const sessions = reviewSessions([{ workspaceId, reviewLog }]);

    expect(sessions).toHaveLength(10);
    expect(sessions[0]?.endedAt).toBe(1101);
  });

  it("starts a sitting for steps on a day that was not opened", () => {
    const sessions = reviewSessions([
      {
        workspaceId,
        reviewLog: [
          ...logOf(0, [[10, { kind: "opened" }]]),
          ...logOf(86_400_000, [[20, accept(false)]]),
        ],
      },
    ]);

    expect(sessions).toMatchObject([
      { day: { start: 86_400_000 }, startedAt: 20, endedAt: 20 },
    ]);
  });
});
