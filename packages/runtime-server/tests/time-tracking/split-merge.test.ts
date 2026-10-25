import { describe, expect, it } from "@effect/vitest";
import {
  InvalidTimeEntryIntervalError,
  TimeTrackingOperations,
} from "@recount/domain/time-tracking";
import { AuthorizationError, generateUUID, TimeEntryId } from "@recount/kernel";
import { DateTime, Effect } from "effect";

import { seedCompletedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { TimeTrackingQueries } from "../../src/capabilities/time-tracking/time-tracking-queries.ts";
import { asMember, RuntimeTestLayer } from "../harness/runtime.ts";

const at = (time: string) => DateTime.makeUnsafe(`2026-10-09T${time}:00Z`);

const seedMember = Effect.gen(function* () {
  const workspace = yield* seedWorkspace();

  return yield* seedUserWithWorkspaceMembership({ workspace, role: "member" });
});

describe("splitting and merging Time Entries", () => {
  it.effect("splits inside the interval and keeps both parts' fields", () =>
    Effect.gen(function* () {
      const owner = yield* seedMember;

      const entry = yield* seedCompletedTimeEntry({
        member: owner,
        startedAt: at("09:00"),
        stoppedAt: at("11:00"),
      });

      yield* Effect.gen(function* () {
        const timeTrackingOperations = yield* TimeTrackingOperations;
        const timeTrackingQueries = yield* TimeTrackingQueries;
        const secondId = TimeEntryId.make(generateUUID());

        const [first, second] =
          yield* timeTrackingOperations.splitCompletedTimeEntry({
            id: entry.id,
            at: at("10:15"),
            secondId,
          });

        expect(first).toStrictEqual({ ...entry, stoppedAt: at("10:15") });
        expect(second).toStrictEqual({
          ...entry,
          id: secondId,
          startedAt: at("10:15"),
        });
        expect(yield* timeTrackingQueries.listTimeEntries).toHaveLength(2);

        for (const edge of [at("09:00"), at("11:00"), at("12:00")]) {
          expect(
            yield* timeTrackingOperations
              .splitCompletedTimeEntry({
                id: first.id,
                at: edge,
                secondId: TimeEntryId.make(generateUUID()),
              })
              .pipe(Effect.flip)
          ).toBeInstanceOf(InvalidTimeEntryIntervalError);
        }
      }).pipe(asMember(owner));
    }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect(
    "merges into the earlier entry and covers the gap between them",
    () =>
      Effect.gen(function* () {
        const owner = yield* seedMember;

        const earlier = yield* seedCompletedTimeEntry({
          member: owner,
          startedAt: at("09:00"),
          stoppedAt: at("10:00"),
        });

        const later = yield* seedCompletedTimeEntry({
          member: owner,
          startedAt: at("10:30"),
          stoppedAt: at("11:00"),
        });

        yield* Effect.gen(function* () {
          const timeTrackingOperations = yield* TimeTrackingOperations;
          const timeTrackingQueries = yield* TimeTrackingQueries;

          const merged =
            yield* timeTrackingOperations.mergeCompletedTimeEntries(
              later.id,
              earlier.id
            );

          expect(merged).toStrictEqual({ ...earlier, stoppedAt: at("11:00") });
          expect(yield* timeTrackingQueries.listTimeEntries).toStrictEqual([
            merged,
          ]);
        }).pipe(asMember(owner));
      }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect("refuses to split or merge another Member's entries", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const otherMember = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const ownersEntry = yield* seedCompletedTimeEntry({
        member: owner,
        startedAt: at("09:00"),
        stoppedAt: at("10:00"),
      });

      const otherMembersEntry = yield* seedCompletedTimeEntry({
        member: otherMember,
        startedAt: at("10:00"),
        stoppedAt: at("11:00"),
      });

      yield* Effect.gen(function* () {
        const timeTrackingOperations = yield* TimeTrackingOperations;

        expect(
          yield* timeTrackingOperations
            .splitCompletedTimeEntry({
              id: ownersEntry.id,
              at: at("09:30"),
              secondId: TimeEntryId.make(generateUUID()),
            })
            .pipe(Effect.flip)
        ).toBeInstanceOf(AuthorizationError);
        expect(
          yield* timeTrackingOperations
            .mergeCompletedTimeEntries(otherMembersEntry.id, ownersEntry.id)
            .pipe(Effect.flip)
        ).toBeInstanceOf(AuthorizationError);
      }).pipe(asMember(otherMember));
    }).pipe(Effect.provide(RuntimeTestLayer))
  );
});
