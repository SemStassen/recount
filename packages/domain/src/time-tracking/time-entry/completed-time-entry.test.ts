import { describe, expect, it } from "@effect/vitest";
import {
  generateUUID,
  ProjectId,
  TimeEntryId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { DateTime, Effect } from "effect";

import {
  CompletedTimeEntry,
  createCompletedTimeEntry,
  updateCompletedTimeEntry,
} from "./completed-time-entry.ts";

const nine = DateTime.makeUnsafe("2026-10-19T09:00:00Z");

const ten = DateTime.makeUnsafe("2026-10-19T10:00:00Z");

const fields = {
  id: TimeEntryId.make(generateUUID()),
  workspaceMemberId: WorkspaceMemberId.make(generateUUID()),
  projectId: null,
  activityId: null,
};

describe("completed Time Entry intervals", () => {
  it.effect.each([
    ["a stop after the start", nine, ten],
    ["a zero-length interval", nine, nine],
  ] as const)("creating accepts %s", ([, startedAt, stoppedAt]) =>
    Effect.gen(function* () {
      expect(
        yield* createCompletedTimeEntry({ ...fields, startedAt, stoppedAt })
      ).toStrictEqual(
        CompletedTimeEntry.make({ ...fields, startedAt, stoppedAt })
      );
    })
  );

  it.effect("creating rejects a stop before the start", () =>
    Effect.gen(function* () {
      const error = yield* createCompletedTimeEntry({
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

      const projectId = ProjectId.make(generateUUID());

      expect(
        yield* updateCompletedTimeEntry(entry, { projectId })
      ).toStrictEqual({ ...entry, projectId });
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
