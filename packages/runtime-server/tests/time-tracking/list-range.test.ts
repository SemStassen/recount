import { describe, expect, it } from "@effect/vitest";
import { StartTimerCommand } from "@recount/domain/time-tracking";
import { DateTime, Effect } from "effect";

import { CommandDispatcher } from "#sync";

import { seedCompletedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { TimeTrackingQueries } from "../../src/capabilities/time-tracking/time-tracking-queries.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const at = (time: string) => DateTime.makeUnsafe(`2026-10-09T${time}Z`);

describe("listing time entries by range", () => {
  it.effect(
    "lists the Completed Time Entries that overlap the range, including ones crossing its edges",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const seed = (startedAt: string, stoppedAt: string) =>
          seedCompletedTimeEntry({
            member,
            startedAt: at(startedAt),
            stoppedAt: at(stoppedAt),
          });

        yield* seed("07:00:00", "08:00:00");
        const crossingStart = yield* seed("08:30:00", "09:30:00");
        const inside = yield* seed("10:00:00", "11:00:00");
        const crossingEnd = yield* seed("11:30:00", "12:30:00");
        yield* seed("12:00:00", "13:00:00");

        yield* CommandDispatcher.pipe(
          Effect.flatMap((commandDispatcher) =>
            commandDispatcher.dispatch(
              StartTimerCommand.make({ input: { startedAt: at("10:30:00") } })
            )
          ),
          asMember(member)
        );

        const timeEntries = yield* TimeTrackingQueries.pipe(
          Effect.flatMap((timeTrackingQueries) =>
            timeTrackingQueries.listTimeEntries({
              start: at("08:00:00"),
              end: at("12:00:00"),
            })
          ),
          asMember(member)
        );

        expect(
          timeEntries.toSorted(
            (a, b) =>
              a.startedAt.epochMilliseconds - b.startedAt.epochMilliseconds
          )
        ).toStrictEqual([crossingStart, inside, crossingEnd]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
