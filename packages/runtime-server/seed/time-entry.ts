import { Database, timeEntriesTable } from "@recount/db";
import { makeTimeEntrySeed } from "@recount/domain/seed/time-entry";
import type { TimeEntrySeedInput } from "@recount/domain/seed/time-entry";
import { Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { TimeEntryRow } from "#capabilities/time-entry/adapters";

import type { WorkspaceMemberSeed } from "./workspace-member.ts";

/** Store a Time Entry of a seeded Workspace Member. Unset fields take the defaults of `makeTimeEntrySeed`. */
export const seedTimeEntry = Effect.fnUntraced(function* ({
  member,
  ...input
}: { readonly member: WorkspaceMemberSeed } & Omit<
  TimeEntrySeedInput,
  "workspaceMemberId"
>) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const timeEntry = makeTimeEntrySeed({
    ...input,
    workspaceMemberId: member.activeWorkspaceMember.id,
  });

  const row = yield* Schema.encodeEffect(TimeEntryRow)(timeEntry).pipe(
    Effect.orDie
  );

  yield* transaction.withTransaction(member.actor.workspaceId)(
    database.drizzle
      .insert(timeEntriesTable)
      .values({ ...row, workspaceId: member.actor.workspaceId })
      .execute()
  );

  return timeEntry;
});
