import { describe, expect, it } from "@effect/vitest";
import {
  CreateTimeEntryCommand,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-tracking";
import { DateTime, Effect } from "effect";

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
  it.effect("an update changes the notes and keeps them in the list", () =>
    Effect.gen(function* () {
      const { member, commandDispatcher, timeTrackingQueries } = yield* setup;

      const create = CreateTimeEntryCommand.make({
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
        UpdateTimeEntryCommand.make({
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
