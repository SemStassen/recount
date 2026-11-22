import { describe, expect, it } from "@effect/vitest";
import {
  InvalidTimeEntryIntervalError,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import { DateTime, Effect, Exit, Schema } from "effect";

import { seedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { TimeEntryQueries } from "../../src/capabilities/time-entry/time-entry-queries.ts";
import { TimeEntryRow } from "../../src/capabilities/time-entry/time-entry-row.ts";
import {
  asWorkspaceMember,
  dispatchAs,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const nine = DateTime.makeUnsafe("2026-10-09T09:00:00Z");

const ten = DateTime.makeUnsafe("2026-10-09T10:00:00Z");

const eleven = DateTime.makeUnsafe("2026-10-09T11:00:00Z");

describe("Time Entry interval on update", () => {
  it.effect.each([
    ["a start after the stop", { startedAt: eleven }],
    [
      "a stop before the start",
      { stoppedAt: DateTime.subtract(nine, { hours: 1 }) },
    ],
  ] as const)("rejects %s and keeps the entry", ([, patch]) =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const member = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const entry = yield* seedTimeEntry({
        member,
        startedAt: nine,
        stoppedAt: ten,
      });

      const error = yield* dispatchAs(member)(
        UpdateTimeEntryCommand.make({ input: { id: entry.id, patch } })
      ).pipe(Effect.flip);

      expect(error).toBeInstanceOf(InvalidTimeEntryIntervalError);

      const timeEntries = yield* TimeEntryQueries.pipe(
        Effect.flatMap((timeEntryQueries) =>
          timeEntryQueries.list({ start: nine, end: eleven })
        ),
        asWorkspaceMember(member)
      );

      expect(timeEntries).toStrictEqual([entry]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

describe("Time Entry row", () => {
  it("refuses a stored row that stops before it starts", () => {
    expect(
      Exit.isFailure(
        Schema.decodeExit(TimeEntryRow)({
          id: "01900000-0000-7000-8000-000000000001",
          workspaceMemberId: "01900000-0000-7000-8000-000000000002",
          projectId: null,
          activityId: null,
          startedAt: new Date("2026-10-09T11:00:00Z"),
          stoppedAt: new Date("2026-10-09T10:00:00Z"),
          notes: "",
        })
      )
    ).toBe(true);
  });
});
