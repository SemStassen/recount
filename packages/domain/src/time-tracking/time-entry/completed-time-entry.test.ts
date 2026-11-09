import { describe, expect, it } from "@effect/vitest";
import {
  generateUuid,
  ProjectId,
  TimeEntryId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { DateTime, Effect } from "effect";

import {
  CompletedTimeEntry,
  makeCompletedTimeEntry,
  updateCompletedTimeEntry,
} from "./completed-time-entry.ts";

const nine = DateTime.makeUnsafe("2026-10-19T09:00:00Z");

const ten = DateTime.makeUnsafe("2026-10-19T10:00:00Z");

const fields = {
  id: TimeEntryId.make(generateUuid()),
  workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
  projectId: null,
  activityId: null,
  notes: "",
};

describe("completed Time Entry intervals", () => {
  it.effect.each([
    ["a stop after the start", nine, ten],
    ["a zero-length interval", nine, nine],
  ] as const)("creating accepts %s", ([, startedAt, stoppedAt]) =>
    Effect.gen(function* () {
      const completedTimeEntry = yield* makeCompletedTimeEntry({
        ...fields,
        startedAt,
        stoppedAt,
      });

      expect(completedTimeEntry).toStrictEqual(
        CompletedTimeEntry.make({ ...fields, startedAt, stoppedAt })
      );
    })
  );

  it.effect("creating rejects a stop before the start", () =>
    Effect.gen(function* () {
      const error = yield* makeCompletedTimeEntry({
        ...fields,
        startedAt: ten,
        stoppedAt: nine,
      }).pipe(Effect.flip);

      expect(error._tag).toBe("time-tracking/InvalidTimeEntryIntervalError");
    })
  );

  it.effect("updating applies only the patched fields", () =>
    Effect.gen(function* () {
      const entry = CompletedTimeEntry.make({
        ...fields,
        startedAt: nine,
        stoppedAt: ten,
      });

      const projectId = ProjectId.make(generateUuid());

      const updated = yield* updateCompletedTimeEntry(entry, {
        projectId,
      });

      expect(updated).toStrictEqual({ ...entry, projectId });
    })
  );

  it.effect("updating rejects a patch that moves the start past the stop", () =>
    Effect.gen(function* () {
      const entry = CompletedTimeEntry.make({
        ...fields,
        startedAt: nine,
        stoppedAt: ten,
      });

      const error = yield* updateCompletedTimeEntry(entry, {
        startedAt: DateTime.makeUnsafe("2026-10-19T11:00:00Z"),
      }).pipe(Effect.flip);

      expect(error._tag).toBe("time-tracking/InvalidTimeEntryIntervalError");
    })
  );
});
