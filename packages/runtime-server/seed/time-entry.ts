import { Database, timeEntriesTable } from "@recount/db";
import { makeTimeEntryFixture } from "@recount/domain/fixtures/time-entry";
import type { TimeEntryFixtureInput } from "@recount/domain/fixtures/time-entry";
import { Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { TimeEntryRow } from "#capabilities/time-entry/adapters";

import type { SeededWorkspaceMember } from "./workspace-member.ts";

/** Store a Time Entry of a seeded Workspace Member. Unset fields take the defaults of `makeTimeEntryFixture`. */
export const seedTimeEntry = Effect.fnUntraced(function* ({
  workspaceMember,
  ...input
}: { readonly workspaceMember: SeededWorkspaceMember } & Omit<
  TimeEntryFixtureInput,
  "workspaceMemberId"
>) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const timeEntry = makeTimeEntryFixture({
    ...input,
    workspaceMemberId: workspaceMember.activeWorkspaceMember.id,
  });

  const row = yield* Schema.encodeEffect(TimeEntryRow)(timeEntry).pipe(
    Effect.orDie
  );

  yield* transaction.withTransaction(workspaceMember.actor.workspaceId)(
    database.drizzle
      .insert(timeEntriesTable)
      .values({ ...row, workspaceId: workspaceMember.actor.workspaceId })
      .execute()
  );

  return timeEntry;
});
