import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect } from "effect";

import { seedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { TimeEntryQueries } from "../../src/capabilities/time-entry/time-entry-queries.ts";
import {
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const testDayAt = (time: string) => DateTime.makeUnsafe(`2026-10-09T${time}Z`);

describe("listing time entries by range", () => {
  it.effect(
    "lists the Time Entries that overlap the range, including ones crossing its edges",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const workspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const seed = (startedAt: string, stoppedAt: string) =>
          seedTimeEntry({
            workspaceMember,
            interval: {
              start: testDayAt(startedAt),
              end: testDayAt(stoppedAt),
            },
          });

        yield* seed("07:00:00", "08:00:00");
        const crossingStart = yield* seed("07:30:00", "08:30:00");
        const inside = yield* seed("10:00:00", "11:00:00");
        const crossingEnd = yield* seed("11:30:00", "12:30:00");
        yield* seed("12:00:00", "13:00:00");

        const timeEntries = yield* TimeEntryQueries.pipe(
          Effect.flatMap((timeEntryQueries) =>
            timeEntryQueries.list({
              start: testDayAt("08:00:00"),
              end: testDayAt("12:00:00"),
            })
          ),
          asWorkspaceMember(workspaceMember)
        );

        expect(
          timeEntries.toSorted(
            (a, b) =>
              a.interval.start.epochMilliseconds -
              b.interval.start.epochMilliseconds
          )
        ).toStrictEqual([crossingStart, inside, crossingEnd]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
