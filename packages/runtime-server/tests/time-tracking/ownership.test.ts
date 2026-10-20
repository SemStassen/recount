import { describe, expect, expectTypeOf, it } from "@effect/vitest";
import type { Database } from "@recount/db";
import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import { TimeTrackingOperations } from "@recount/domain/time-tracking";
import {
  AuthorizationError,
  generateUUID,
  TimeEntryId,
  WorkspaceActor,
} from "@recount/kernel";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import { ActivityLookupRepositoryPgLayer } from "../../src/capabilities/activity/activity-lookup-repository.pg.ts";
import { ProjectLookupRepositoryPgLayer } from "../../src/capabilities/project/project-lookup-repository.pg.ts";
import { TimeEntryLookupRepositoryPgLayer } from "../../src/capabilities/time-tracking/time-entry-lookup-repository.pg.ts";
import { TimeTrackingQueries } from "../../src/capabilities/time-tracking/time-tracking-queries.ts";
import { EventStorePgLayer } from "../../src/execution/event-store.pg.ts";
import {
  makeWorkspaceFixture,
  makeUserFixture,
  makeWorkspaceMemberFixture,
} from "../fixtures/workspace.ts";
import { makeRuntimeTestHarness } from "../harness/runtime.ts";

class RequestLabel extends Context.Service<RequestLabel, string>()(
  "tests/time-tracking/RequestLabel"
) {}

const services = Layer.merge(
  TimeTrackingOperations.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        ActivityLookupRepositoryPgLayer,
        ProjectLookupRepositoryPgLayer,
        TimeEntryLookupRepositoryPgLayer,
        EventStorePgLayer
      )
    )
  ),
  TimeTrackingQueries.layer.pipe(Layer.provide(EventStorePgLayer))
);

const startedAt = DateTime.makeUnsafe("2026-10-09T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-09T10:00:00Z");

describe("time-tracking ownership in one Workspace", () => {
  it.effect(
    "rebinds the same read to each actor without losing shared storage or extra requirements",
    () => {
      const workspace = makeWorkspaceFixture();

      const alice = makeWorkspaceMemberFixture({
        workspace,
        user: makeUserFixture({ fullName: "Alice" }),
      });

      const bob = makeWorkspaceMemberFixture({
        workspace,
        user: makeUserFixture({ fullName: "Bob" }),
      });

      const harness = makeRuntimeTestHarness({
        database: pgliteDatabaseLayer,
        workspaces: [{ workspace, members: [alice, bob] }],
        services,
      });

      const asAlice = harness.as(alice);
      const asBob = harness.as(bob);

      const read = Effect.gen(function* () {
        const timeTrackingQueries = yield* TimeTrackingQueries;

        return {
          actor: yield* WorkspaceActor,
          label: yield* RequestLabel,
          entries: yield* timeTrackingQueries.listTimeEntries,
        };
      });

      const bobRead = read.pipe(asBob);
      expectTypeOf<
        Extract<Effect.Services<typeof bobRead>, RequestLabel>
      >().toEqualTypeOf<RequestLabel>();
      expectTypeOf<
        Extract<
          Effect.Services<typeof bobRead>,
          WorkspaceActor | TimeTrackingQueries
        >
      >().toEqualTypeOf<never>();
      expectTypeOf<
        Extract<Effect.Services<typeof bobRead>, Database>
      >().toEqualTypeOf<Database>();

      return Effect.gen(function* () {
        const entry = yield* TimeTrackingOperations.pipe(
          Effect.flatMap((timeTrackingOperations) =>
            timeTrackingOperations.createCompletedTimeEntry({
              id: TimeEntryId.make(generateUUID()),
              projectId: null,
              activityId: null,
              startedAt,
              stoppedAt,
            })
          ),
          asAlice
        );

        const aliceRead = read.pipe(asAlice);

        const expectedAlice = {
          actor: alice.actor,
          label: "request",
          entries: [entry],
        };

        expect(yield* aliceRead).toStrictEqual(expectedAlice);
        expect(
          yield* Effect.all([aliceRead, bobRead], { concurrency: "unbounded" })
        ).toStrictEqual([
          expectedAlice,
          { actor: bob.actor, label: "request", entries: [] },
        ]);
        expect(yield* bobRead).toStrictEqual({
          actor: bob.actor,
          label: "request",
          entries: [],
        });
        expect(yield* aliceRead).toStrictEqual(expectedAlice);
      }).pipe(
        Effect.provideService(RequestLabel, "request"),
        Effect.provide(harness.layer)
      );
    }
  );

  it.effect(
    "denies other Members and admins writes while letting the owning Member stop, edit, and delete",
    () => {
      const workspace = makeWorkspaceFixture();

      const alice = makeWorkspaceMemberFixture({
        workspace,
        user: makeUserFixture({ fullName: "Alice" }),
      });

      const bob = makeWorkspaceMemberFixture({
        workspace,
        user: makeUserFixture({ fullName: "Bob" }),
      });

      const admin = makeWorkspaceMemberFixture({
        workspace,
        user: makeUserFixture(),
        role: "admin",
      });

      const harness = makeRuntimeTestHarness({
        database: pgliteDatabaseLayer,
        workspaces: [{ workspace, members: [alice, bob, admin] }],
        services,
      });

      const asAlice = harness.as(alice);

      return Effect.gen(function* () {
        const timer = yield* TimeTrackingOperations.pipe(
          Effect.flatMap((timeTrackingOperations) =>
            timeTrackingOperations.startTimer({
              id: TimeEntryId.make(generateUUID()),
              projectId: null,
              activityId: null,
              startedAt,
            })
          ),
          asAlice
        );

        for (const member of [bob, admin]) {
          yield* Effect.gen(function* () {
            const timeTrackingOperations = yield* TimeTrackingOperations;
            const timeTrackingQueries = yield* TimeTrackingQueries;
            expect(yield* timeTrackingQueries.getActiveTimer).toStrictEqual(
              Option.none()
            );
            expect(
              yield* timeTrackingOperations
                .stopTimer({ id: timer.id, stoppedAt })
                .pipe(Effect.flip)
            ).toBeInstanceOf(AuthorizationError);
            expect(
              yield* timeTrackingOperations
                .deleteTimeEntry({ id: timer.id })
                .pipe(Effect.flip)
            ).toBeInstanceOf(AuthorizationError);
          }).pipe(harness.as(member));
        }

        const completed = yield* TimeTrackingOperations.pipe(
          Effect.flatMap((timeTrackingOperations) =>
            timeTrackingOperations.stopTimer({
              id: timer.id,
              stoppedAt,
            })
          ),
          asAlice
        );

        expect(completed.id).toBe(timer.id);
        expect(completed.workspaceMemberId).toBe(alice.member.id);

        for (const member of [bob, admin]) {
          yield* Effect.gen(function* () {
            const timeTrackingOperations = yield* TimeTrackingOperations;
            expect(
              yield* timeTrackingOperations
                .updateCompletedTimeEntry({
                  id: completed.id,
                  patch: {
                    stoppedAt: startedAt,
                  },
                })
                .pipe(Effect.flip)
            ).toBeInstanceOf(AuthorizationError);
            expect(
              yield* timeTrackingOperations
                .deleteTimeEntry({ id: completed.id })
                .pipe(Effect.flip)
            ).toBeInstanceOf(AuthorizationError);
          }).pipe(harness.as(member));
        }

        yield* Effect.gen(function* () {
          const timeTrackingQueries = yield* TimeTrackingQueries;
          const timeTrackingOperations = yield* TimeTrackingOperations;
          expect(yield* timeTrackingQueries.listTimeEntries).toStrictEqual([
            completed,
          ]);
          expect(yield* timeTrackingQueries.getActiveTimer).toStrictEqual(
            Option.none()
          );

          const updated =
            yield* timeTrackingOperations.updateCompletedTimeEntry({
              id: completed.id,
              patch: {
                stoppedAt: startedAt,
              },
            });

          expect(updated.id).toBe(completed.id);
          expect(updated.stoppedAt).toStrictEqual(startedAt);
          expect(yield* timeTrackingQueries.listTimeEntries).toStrictEqual([
            updated,
          ]);
          yield* timeTrackingOperations.deleteTimeEntry({ id: completed.id });
          expect(yield* timeTrackingQueries.listTimeEntries).toStrictEqual([]);
        }).pipe(asAlice);
      }).pipe(Effect.provide(harness.layer));
    }
  );
});
