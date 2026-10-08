import { assert, describe, expectTypeOf, it } from "@effect/vitest";
import type { Database } from "@recount/db";
import {
  AuthorizationError,
  generateUUID,
  TimeEntryId,
  WorkspaceActor,
} from "@recount/kernel";
import { TimeTrackingOperations } from "@recount/modules/time-tracking";
import { Context, DateTime, Effect, Layer, Option } from "effect";

import { ActivityRepositoryLayer } from "../../src/modules/activity/activity-repository.ts";
import { ProjectRepositoryLayer } from "../../src/modules/project/project-repository.ts";
import { TimeEntryRepositoryLayer } from "../../src/modules/time-tracking/time-entry-repository.ts";
import { TimeTrackingQueries } from "../../src/modules/time-tracking/time-tracking-queries.ts";
import {
  makeWorkspaceFixture,
  makeWorkspaceMemberFixture,
  seedWorkspaceMember,
} from "../fixtures/workspace.ts";
import { withTestActor, workspaceTestLayer } from "../harness/workspace.ts";

class RequestLabel extends Context.Service<RequestLabel, string>()(
  "tests/time-tracking/RequestLabel"
) {}

const services = Layer.merge(
  TimeTrackingOperations.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        ActivityRepositoryLayer,
        ProjectRepositoryLayer,
        TimeEntryRepositoryLayer
      )
    )
  ),
  TimeTrackingQueries.layer
);

const startedAt = DateTime.makeUnsafe("2026-10-09T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-09T10:00:00Z");

describe("time-tracking ownership in one Workspace", () => {
  it.effect(
    "rebinds the same read to each actor without losing shared storage or extra requirements",
    () => {
      const workspace = makeWorkspaceFixture({ role: "member" });
      const bob = makeWorkspaceMemberFixture(workspace.workspace.id);
      const asAlice = withTestActor(services, workspace.actor);
      const asBob = withTestActor(services, bob.actor);

      const read = Effect.gen(function* () {
        const queries = yield* TimeTrackingQueries;

        return {
          actor: yield* WorkspaceActor,
          label: yield* RequestLabel,
          entries: yield* queries.listTimeEntries,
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
        yield* seedWorkspaceMember(bob);

        const entry = yield* TimeTrackingOperations.pipe(
          Effect.flatMap((operations) =>
            operations.createCompletedTimeEntry({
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
          actor: workspace.actor,
          label: "request",
          entries: [entry],
        };

        assert.deepStrictEqual(yield* aliceRead, expectedAlice);
        assert.deepStrictEqual(
          yield* Effect.all([aliceRead, bobRead], { concurrency: "unbounded" }),
          [expectedAlice, { actor: bob.actor, label: "request", entries: [] }]
        );
        assert.deepStrictEqual(yield* bobRead, {
          actor: bob.actor,
          label: "request",
          entries: [],
        });
        assert.deepStrictEqual(yield* aliceRead, expectedAlice);
      }).pipe(
        Effect.provideService(RequestLabel, "request"),
        Effect.provide(workspaceTestLayer(workspace))
      );
    }
  );

  it.effect(
    "denies other Members and admins writes while letting the owning Member stop, edit, and delete",
    () => {
      const workspace = makeWorkspaceFixture({ role: "member" });
      const bob = makeWorkspaceMemberFixture(workspace.workspace.id);

      const admin = makeWorkspaceMemberFixture(workspace.workspace.id, {
        role: "admin",
      });

      const asAlice = withTestActor(services, workspace.actor);

      return Effect.gen(function* () {
        yield* seedWorkspaceMember(bob);
        yield* seedWorkspaceMember(admin);

        const timer = yield* TimeTrackingOperations.pipe(
          Effect.flatMap((operations) =>
            operations.startTimer({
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
            const operations = yield* TimeTrackingOperations;
            const queries = yield* TimeTrackingQueries;
            assert.deepStrictEqual(
              yield* queries.getActiveTimer,
              Option.none()
            );
            assert.instanceOf(
              yield* operations
                .stopTimer(timer.id, stoppedAt)
                .pipe(Effect.flip),
              AuthorizationError
            );
            assert.instanceOf(
              yield* operations.deleteTimeEntry(timer.id).pipe(Effect.flip),
              AuthorizationError
            );
          }).pipe(withTestActor(services, member.actor));
        }

        const completed = yield* TimeTrackingOperations.pipe(
          Effect.flatMap((operations) =>
            operations.stopTimer(timer.id, stoppedAt)
          ),
          asAlice
        );

        assert.strictEqual(completed.id, timer.id);
        assert.strictEqual(completed.workspaceMemberId, workspace.member.id);

        for (const member of [bob, admin]) {
          yield* Effect.gen(function* () {
            const operations = yield* TimeTrackingOperations;
            assert.instanceOf(
              yield* operations
                .updateCompletedTimeEntry(completed.id, {
                  stoppedAt: startedAt,
                })
                .pipe(Effect.flip),
              AuthorizationError
            );
            assert.instanceOf(
              yield* operations.deleteTimeEntry(completed.id).pipe(Effect.flip),
              AuthorizationError
            );
          }).pipe(withTestActor(services, member.actor));
        }

        yield* Effect.gen(function* () {
          const queries = yield* TimeTrackingQueries;
          const operations = yield* TimeTrackingOperations;
          assert.deepStrictEqual(yield* queries.listTimeEntries, [completed]);
          assert.deepStrictEqual(yield* queries.getActiveTimer, Option.none());

          const updated = yield* operations.updateCompletedTimeEntry(
            completed.id,
            {
              stoppedAt: startedAt,
            }
          );

          assert.strictEqual(updated.id, completed.id);
          assert.deepStrictEqual(updated.stoppedAt, startedAt);
          assert.deepStrictEqual(yield* queries.listTimeEntries, [updated]);
          yield* operations.deleteTimeEntry(completed.id);
          assert.deepStrictEqual(yield* queries.listTimeEntries, []);
        }).pipe(asAlice);
      }).pipe(Effect.provide(workspaceTestLayer(workspace)));
    }
  );
});
