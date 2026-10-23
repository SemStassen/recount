import { describe, expect, expectTypeOf, it } from "@effect/vitest";
import type { Database } from "@recount/db";
import { TimeTrackingOperations } from "@recount/domain/time-tracking";
import {
  AuthorizationError,
  generateUUID,
  TimeEntryId,
  WorkspaceActor,
} from "@recount/kernel";
import { Context, DateTime, Effect, Option } from "effect";

import { TimeTrackingQueries } from "../../src/capabilities/time-tracking/time-tracking-queries.ts";
import { makeUserFixture } from "../fixtures/user.ts";
import {
  makeWorkspaceActorFixture,
  makeWorkspaceMemberFixture,
} from "../fixtures/workspace-member.ts";
import { makeWorkspaceFixture } from "../fixtures/workspace.ts";
import { Given, makeRuntimeTestHarness } from "../harness/runtime.ts";

class RequestLabel extends Context.Service<RequestLabel, string>()(
  "tests/time-tracking/RequestLabel"
) {}

const startedAt = DateTime.makeUnsafe("2026-10-09T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-09T10:00:00Z");

describe("time-tracking ownership in one Workspace", () => {
  it.effect(
    "rebinds the same read to each actor without losing shared storage or extra requirements",
    () => {
      const workspace = makeWorkspaceFixture();

      const alice = makeUserFixture({ fullName: "Alice" });
      const bob = makeUserFixture({ fullName: "Bob" });
      const aliceMember = makeWorkspaceMemberFixture({ user: alice });
      const bobMember = makeWorkspaceMemberFixture({ user: bob });

      const harness = makeRuntimeTestHarness({
        given: [
          Given.Workspace({ workspace }),
          Given.User({ user: alice }),
          Given.User({ user: bob }),
          Given.WorkspaceMember({ workspace, member: aliceMember }),
          Given.WorkspaceMember({ workspace, member: bobMember }),
        ],
      });

      const asAlice = harness.asMember(aliceMember);
      const asBob = harness.asMember(bobMember);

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
          actor: makeWorkspaceActorFixture({ workspace, member: aliceMember }),
          label: "request",
          entries: [entry],
        };

        expect(yield* aliceRead).toStrictEqual(expectedAlice);
        expect(
          yield* Effect.all([aliceRead, bobRead], { concurrency: "unbounded" })
        ).toStrictEqual([
          expectedAlice,
          {
            actor: makeWorkspaceActorFixture({ workspace, member: bobMember }),
            label: "request",
            entries: [],
          },
        ]);
        expect(yield* bobRead).toStrictEqual({
          actor: makeWorkspaceActorFixture({ workspace, member: bobMember }),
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

      const alice = makeUserFixture({ fullName: "Alice" });
      const bob = makeUserFixture({ fullName: "Bob" });
      const admin = makeUserFixture({ fullName: "Admin" });
      const aliceMember = makeWorkspaceMemberFixture({ user: alice });
      const bobMember = makeWorkspaceMemberFixture({ user: bob });

      const adminMember = makeWorkspaceMemberFixture({
        user: admin,
        role: "admin",
      });

      const harness = makeRuntimeTestHarness({
        given: [
          Given.Workspace({ workspace }),
          Given.User({ user: alice }),
          Given.User({ user: bob }),
          Given.User({ user: admin }),
          Given.WorkspaceMember({ workspace, member: aliceMember }),
          Given.WorkspaceMember({ workspace, member: bobMember }),
          Given.WorkspaceMember({ workspace, member: adminMember }),
        ],
      });

      const asAlice = harness.asMember(aliceMember);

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

        for (const member of [bobMember, adminMember]) {
          yield* Effect.gen(function* () {
            const timeTrackingOperations = yield* TimeTrackingOperations;
            const timeTrackingQueries = yield* TimeTrackingQueries;
            expect(yield* timeTrackingQueries.getActiveTimer).toStrictEqual(
              Option.none()
            );
            expect(
              yield* timeTrackingOperations
                .stopTimer(timer.id, stoppedAt)
                .pipe(Effect.flip)
            ).toBeInstanceOf(AuthorizationError);
            expect(
              yield* timeTrackingOperations
                .deleteTimeEntry(timer.id)
                .pipe(Effect.flip)
            ).toBeInstanceOf(AuthorizationError);
          }).pipe(harness.asMember(member));
        }

        const completed = yield* TimeTrackingOperations.pipe(
          Effect.flatMap((timeTrackingOperations) =>
            timeTrackingOperations.stopTimer(timer.id, stoppedAt)
          ),
          asAlice
        );

        expect(completed.id).toBe(timer.id);
        expect(completed.workspaceMemberId).toBe(aliceMember.id);

        for (const member of [bobMember, adminMember]) {
          yield* Effect.gen(function* () {
            const timeTrackingOperations = yield* TimeTrackingOperations;
            expect(
              yield* timeTrackingOperations
                .updateCompletedTimeEntry(completed.id, {
                  stoppedAt: startedAt,
                })
                .pipe(Effect.flip)
            ).toBeInstanceOf(AuthorizationError);
            expect(
              yield* timeTrackingOperations
                .deleteTimeEntry(completed.id)
                .pipe(Effect.flip)
            ).toBeInstanceOf(AuthorizationError);
          }).pipe(harness.asMember(member));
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
            yield* timeTrackingOperations.updateCompletedTimeEntry(
              completed.id,
              {
                stoppedAt: startedAt,
              }
            );

          expect(updated.id).toBe(completed.id);
          expect(updated.stoppedAt).toStrictEqual(startedAt);
          expect(yield* timeTrackingQueries.listTimeEntries).toStrictEqual([
            updated,
          ]);
          yield* timeTrackingOperations.deleteTimeEntry(completed.id);
          expect(yield* timeTrackingQueries.listTimeEntries).toStrictEqual([]);
        }).pipe(asAlice);
      }).pipe(Effect.provide(harness.layer));
    }
  );
});
