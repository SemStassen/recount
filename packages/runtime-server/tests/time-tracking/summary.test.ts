import { describe, expect, it } from "@effect/vitest";
import { Database, projectsTable, timeEntriesTable } from "@recount/db";
import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import { generateUUID, ProjectId } from "@recount/kernel";
import { DateTime, Duration, Effect } from "effect";

import { TimeTrackingQueries } from "../../src/capabilities/time-tracking/time-tracking-queries.ts";
import {
  makeUserFixture,
  makeWorkspaceFixture,
  makeWorkspaceMemberFixture,
} from "../fixtures/workspace.ts";
import { makeRuntimeTestHarness } from "../harness/runtime.ts";

const workspace = makeWorkspaceFixture();

const alice = makeWorkspaceMemberFixture({
  workspace,
  user: makeUserFixture({ fullName: "Alice" }),
});

const bob = makeWorkspaceMemberFixture({
  workspace,
  user: makeUserFixture({ fullName: "Bob" }),
});

const projectId = ProjectId.make(generateUUID());

const harness = makeRuntimeTestHarness({
  database: pgliteDatabaseLayer,
  workspaces: [{ workspace, members: [alice, bob] }],
  services: TimeTrackingQueries.layer,
});

const at = (iso: string) => new Date(iso);

describe("time-tracking summary", () => {
  it.effect(
    "totals the actor's Completed Time Entries that started in the range, per Project and Activity",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;

        yield* database.drizzle
          .insert(projectsTable)
          .values({ id: projectId, workspaceId: workspace.id, name: "Site" })
          .execute();

        const entry = (
          member: typeof alice,
          startedAt: string,
          stoppedAt: string | null,
          project: ProjectId | null = projectId
        ) => ({
          id: generateUUID(),
          workspaceId: workspace.id,
          workspaceMemberId: member.member.id,
          projectId: project,
          activityId: null,
          startedAt: at(startedAt),
          stoppedAt: stoppedAt === null ? null : at(stoppedAt),
        });

        yield* database.drizzle
          .insert(timeEntriesTable)
          .values([
            entry(alice, "2026-10-12T09:00:00Z", "2026-10-12T10:30:00Z"),
            entry(alice, "2026-10-13T09:00:00Z", "2026-10-13T09:45:00Z"),
            entry(alice, "2026-10-13T11:00:00Z", "2026-10-13T11:20:00Z", null),
            // Starts in the range and ends after it: counted whole.
            entry(alice, "2026-10-18T23:30:00Z", "2026-10-19T00:30:00Z"),
            // Starts at the exclusive end, before the range, or is still running.
            entry(alice, "2026-10-19T00:00:00Z", "2026-10-19T01:00:00Z"),
            entry(alice, "2026-10-11T23:00:00Z", "2026-10-12T01:00:00Z"),
            entry(alice, "2026-10-14T08:00:00Z", null),
            entry(bob, "2026-10-12T09:00:00Z", "2026-10-12T17:00:00Z"),
          ])
          .execute();

        const totals = yield* TimeTrackingQueries.pipe(
          Effect.flatMap((timeTrackingQueries) =>
            timeTrackingQueries.summarizeTimeEntries({
              startedFrom: DateTime.makeUnsafe("2026-10-12T00:00:00Z"),
              startedBefore: DateTime.makeUnsafe("2026-10-19T00:00:00Z"),
            })
          ),
          harness.as(alice)
        );

        expect(totals).toHaveLength(2);
        expect(totals).toStrictEqual(
          expect.arrayContaining([
            {
              projectId,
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
      }).pipe(Effect.provide(harness.layer))
  );
});
