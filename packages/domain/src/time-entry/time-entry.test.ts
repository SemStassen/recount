import { describe, expect, it } from "@effect/vitest";
import { generateUuid, TimeEntryId, WorkspaceMemberId } from "@recount/kernel";
import { DateTime, Effect } from "effect";

import { TimeEntry, makeTimeEntry } from "./time-entry.ts";

const nine = DateTime.makeUnsafe("2026-10-19T09:00:00Z");

const ten = DateTime.makeUnsafe("2026-10-19T10:00:00Z");

const fields = {
  id: TimeEntryId.make(generateUuid()),
  workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
  projectId: null,
  activityId: null,
  notes: "",
};

describe("Time Entry intervals", () => {
  it.effect.each([
    ["a stop after the start", nine, ten],
    ["a zero-length interval", nine, nine],
  ] as const)("creating accepts %s", ([, startedAt, stoppedAt]) =>
    Effect.gen(function* () {
      const timeEntry = yield* makeTimeEntry({
        ...fields,
        startedAt,
        stoppedAt,
      });

      expect(timeEntry).toStrictEqual(
        TimeEntry.make({ ...fields, startedAt, stoppedAt })
      );
    })
  );

  it.effect("creating rejects a stop before the start", () =>
    Effect.gen(function* () {
      const error = yield* makeTimeEntry({
        ...fields,
        startedAt: ten,
        stoppedAt: nine,
      }).pipe(Effect.flip);

      expect(error._tag).toBe("time-entry/InvalidTimeEntryIntervalError");
    })
  );
});
