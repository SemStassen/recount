import { describe, expect, it } from "@effect/vitest";
import {
  ActivityId,
  generateUuid,
  ProjectId,
  TimeEntryId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { DateTime, Effect } from "effect";

import { CompletedTimeEntry } from "./completed-time-entry.ts";
import { stopTimer, Timer } from "./timer.ts";

const timer = Timer.make({
  id: TimeEntryId.make(generateUuid()),
  workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
  projectId: ProjectId.make(generateUuid()),
  activityId: ActivityId.make(generateUuid()),
  startedAt: DateTime.makeUnsafe("2026-10-19T09:00:00Z"),
  notes: "Homepage hero",
});

describe("stopping a Timer", () => {
  it.effect(
    "completes the same entry with its owner, project, activity and notes",
    () =>
      Effect.gen(function* () {
        const stoppedAt = DateTime.makeUnsafe("2026-10-19T10:00:00Z");

        const stopped = yield* stopTimer(timer, stoppedAt);
        expect(stopped).toStrictEqual(
          CompletedTimeEntry.make({
            id: timer.id,
            workspaceMemberId: timer.workspaceMemberId,
            projectId: timer.projectId,
            activityId: timer.activityId,
            startedAt: timer.startedAt,
            stoppedAt,
            notes: timer.notes,
          })
        );
      })
  );

  it.effect("rejects a stop before the start", () =>
    Effect.gen(function* () {
      const error = yield* stopTimer(
        timer,
        DateTime.makeUnsafe("2026-10-19T08:00:00Z")
      ).pipe(Effect.flip);

      expect(error._tag).toBe("time-tracking/InvalidTimeEntryIntervalError");
    })
  );
});
