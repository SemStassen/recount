import { describe, expect, it } from "@effect/vitest";
import {
  CreateCompletedTimeEntryCommand,
  StartTimerCommand,
  StopTimerCommand,
  UpdateCompletedTimeEntryCommand,
} from "@recount/domain/time-tracking";
import { DateTime, Effect, Option } from "effect";

import { CommandDispatcher } from "#sync";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { TimeTrackingQueries } from "../../src/capabilities/time-tracking/time-tracking-queries.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const startedAt = DateTime.makeUnsafe("2026-10-08T09:00:00Z");

const stoppedAt = DateTime.makeUnsafe("2026-10-08T10:00:00Z");

const setup = Effect.gen(function* () {
  const workspace = yield* seedWorkspace();

  const member = yield* seedUserWithWorkspaceMembership({
    workspace,
    role: "member",
  });

  return {
    member,
    commandDispatcher: yield* CommandDispatcher.pipe(asMember(member)),
    timeTrackingQueries: yield* TimeTrackingQueries.pipe(asMember(member)),
  };
});

describe("time entry notes", () => {
  it.effect("a Timer keeps its notes when it stops", () =>
    Effect.gen(function* () {
      const { commandDispatcher, timeTrackingQueries } = yield* setup;

      const start = StartTimerCommand.make({
        input: { startedAt, notes: "Homepage hero" },
      });

      yield* commandDispatcher.dispatch(start);

      const timer = yield* timeTrackingQueries.findActiveTimer;

      expect(Option.getOrNull(timer)?.notes).toBe("Homepage hero");

      yield* commandDispatcher.dispatch(
        StopTimerCommand.make({ input: { id: start.input.id, stoppedAt } })
      );

      const stopped = yield* timeTrackingQueries.getTimeEntry(start.input.id);

      expect(stopped.notes).toBe("Homepage hero");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("an update changes the notes and keeps them in the list", () =>
    Effect.gen(function* () {
      const { member, commandDispatcher, timeTrackingQueries } = yield* setup;

      const create = CreateCompletedTimeEntryCommand.make({
        input: {
          workspaceMemberId: member.activeWorkspaceMember.id,
          startedAt,
          stoppedAt,
        },
      });

      yield* commandDispatcher.dispatch(create);

      const created = yield* timeTrackingQueries.getTimeEntry(create.input.id);

      expect(created.notes).toBe("");

      yield* commandDispatcher.dispatch(
        UpdateCompletedTimeEntryCommand.make({
          input: { id: create.input.id, patch: { notes: "Client call" } },
        })
      );

      const [timeEntry] = yield* timeTrackingQueries.listTimeEntries({
        start: startedAt,
        end: stoppedAt,
      });

      expect(timeEntry?.notes).toBe("Client call");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
