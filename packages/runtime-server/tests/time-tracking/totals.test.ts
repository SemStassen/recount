import { describe, expect, it } from "@effect/vitest";
import {
  TimeTrackingOperations,
  StartTimerCommand,
} from "@recount/domain/time-tracking";
import { generateUuid, TimeEntryId } from "@recount/kernel";
import { DateTime, Duration, Effect } from "effect";

import { seedProject } from "../../seed/project.ts";
import { seedCompletedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { TimeTrackingQueries } from "../../src/capabilities/time-tracking/time-tracking-queries.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const at = DateTime.makeUnsafe;

describe("time-tracking totals", () => {
  it.effect(
    "totals the actor's Completed Time Entries that started in the range, per Project and Activity",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const reportingMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const otherMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const project = yield* seedProject({ workspace });

        for (const [startedAt, stoppedAt] of [
          ["2026-10-12T09:00:00Z", "2026-10-12T10:30:00Z"],
          ["2026-10-13T09:00:00Z", "2026-10-13T09:45:00Z"],
          ["2026-10-18T23:30:00Z", "2026-10-19T00:30:00Z"],
          ["2026-10-19T00:00:00Z", "2026-10-19T01:00:00Z"],
          ["2026-10-11T23:00:00Z", "2026-10-12T01:00:00Z"],
        ] as const) {
          yield* seedCompletedTimeEntry({
            member: reportingMember,
            project,
            startedAt: at(startedAt),
            stoppedAt: at(stoppedAt),
          });
        }

        yield* seedCompletedTimeEntry({
          member: reportingMember,
          startedAt: at("2026-10-13T11:00:00Z"),
          stoppedAt: at("2026-10-13T11:20:00Z"),
        });

        yield* seedCompletedTimeEntry({
          member: otherMember,
          project,
          startedAt: at("2026-10-12T09:00:00Z"),
          stoppedAt: at("2026-10-12T17:00:00Z"),
        });

        const totals = yield* Effect.gen(function* () {
          const timeTrackingOperations = yield* TimeTrackingOperations;
          const timeTrackingQueries = yield* TimeTrackingQueries;

          yield* timeTrackingOperations.startTimer(
            StartTimerCommand.make({
              input: {
                id: TimeEntryId.make(generateUuid()),
                projectId: project.id,
                activityId: null,
                startedAt: at("2026-10-14T08:00:00Z"),
              },
            })
          );

          return yield* timeTrackingQueries.listTimeEntryTotals({
            start: at("2026-10-12T00:00:00Z"),
            end: at("2026-10-19T00:00:00Z"),
          });
        }).pipe(asMember(reportingMember));

        expect(totals).toHaveLength(2);
        expect(totals).toStrictEqual(
          expect.arrayContaining([
            {
              projectId: project.id,
              activityId: null,
              duration: Duration.minutes(90 + 45 + 60),
              timeEntryCount: 3,
            },
            {
              projectId: null,
              activityId: null,
              duration: Duration.minutes(20),
              timeEntryCount: 1,
            },
          ])
        );
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
