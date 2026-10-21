import { describe, expect, it } from "@effect/vitest";
import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import { TimeTrackingOperations } from "@recount/domain/time-tracking";
import { generateUUID, TimeEntryId } from "@recount/kernel";
import { DateTime, Effect, Layer } from "effect";

import { ActivityLookupRepositoryPgLayer } from "../../src/capabilities/activity/activity-lookup-repository.pg.ts";
import { ProjectLookupRepositoryPgLayer } from "../../src/capabilities/project/project-lookup-repository.pg.ts";
import { TimeEntryHistoryRepositoryPgLayer } from "../../src/capabilities/time-tracking/time-entry-history-repository.pg.ts";
import { TimeEntryRepositoryPgLayer } from "../../src/capabilities/time-tracking/time-entry-repository.pg.ts";
import { TimeTrackingQueries } from "../../src/capabilities/time-tracking/time-tracking-queries.ts";
import {
  makeWorkspaceFixture,
  makeUserFixture,
  makeWorkspaceMemberFixture,
} from "../fixtures/workspace.ts";
import { makeRuntimeTestHarness } from "../harness/runtime.ts";

const services = Layer.merge(
  TimeTrackingOperations.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        ActivityLookupRepositoryPgLayer,
        ProjectLookupRepositoryPgLayer,
        TimeEntryRepositoryPgLayer,
        TimeEntryHistoryRepositoryPgLayer
      )
    )
  ),
  TimeTrackingQueries.layer
);

const iso = (time: DateTime.Utc | null | undefined) =>
  time ? DateTime.formatIso(time) : time;

const at = (time: string) => DateTime.makeUnsafe(`2026-10-09T${time}:00Z`);

describe("Time Entry history", () => {
  it.effect(
    "records each change with its member, keeps it after deletion, and hides it from other Workspaces",
    () => {
      const workspace = makeWorkspaceFixture();
      const otherWorkspace = makeWorkspaceFixture();

      const alice = makeWorkspaceMemberFixture({
        workspace,
        user: makeUserFixture({ fullName: "Alice" }),
      });

      const mallory = makeWorkspaceMemberFixture({
        workspace: otherWorkspace,
        user: makeUserFixture({ fullName: "Mallory" }),
      });

      const harness = makeRuntimeTestHarness({
        database: pgliteDatabaseLayer,
        workspaces: [
          { workspace, members: [alice] },
          { workspace: otherWorkspace, members: [mallory] },
        ],
        services,
      });

      const id = TimeEntryId.make(generateUUID());

      const history = TimeTrackingQueries.pipe(
        Effect.flatMap((queries) => queries.getTimeEntryHistory(id))
      );

      return Effect.gen(function* () {
        yield* Effect.gen(function* () {
          const operations = yield* TimeTrackingOperations;

          yield* operations.startTimer({
            id,
            projectId: null,
            activityId: null,
            startedAt: at("09:00"),
          });
          yield* operations.stopTimer(id, at("10:00"));
          yield* operations.updateCompletedTimeEntry(id, {
            startedAt: at("09:30"),
          });
          // An edit that changes nothing records nothing.
          yield* operations.updateCompletedTimeEntry(id, {
            startedAt: at("09:30"),
          });
          yield* operations.deleteTimeEntry(id);
        }).pipe(harness.as(alice));

        const entries = yield* history.pipe(harness.as(alice));

        expect(entries.map(({ kind }) => kind)).toStrictEqual([
          "created",
          "updated",
          "updated",
          "deleted",
        ]);

        const [started, stopped, rescheduled, deleted] = entries;

        expect(iso(started?.toStartedAt)).toBe(iso(at("09:00")));
        expect(started?.toStoppedAt).toBeNull();
        expect(stopped?.fromStoppedAt).toBeNull();
        expect(iso(stopped?.toStoppedAt)).toBe(iso(at("10:00")));
        expect(stopped?.toStartedAt).toBeNull();
        expect(iso(rescheduled?.fromStartedAt)).toBe(iso(at("09:00")));
        expect(iso(rescheduled?.toStartedAt)).toBe(iso(at("09:30")));
        expect(rescheduled?.toStoppedAt).toBeNull();
        expect(iso(deleted?.fromStoppedAt)).toBe(iso(at("10:00")));
        expect(
          entries.every(
            (entry) => entry.workspaceMemberId === alice.actor.workspaceMemberId
          )
        ).toBe(true);

        const hidden = yield* Effect.flip(history.pipe(harness.as(mallory)));

        expect(hidden._tag).toBe("time-tracking/TimeEntryNotFoundError");
      }).pipe(Effect.provide(harness.layer));
    }
  );
});
