import { commandLogTable, Database } from "@recount/db";
import { CommandId, WorkspaceActor, WorkspaceMemberId } from "@recount/kernel";
import { CommandLog } from "@recount/sync/server";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

const LoggedRow = Schema.Struct({
  workspaceMemberId: WorkspaceMemberId,
  tag: Schema.String,
  command: Schema.Json,
});

const InsertEntry = Schema.Struct({
  commandId: CommandId,
  workspaceMemberId: WorkspaceMemberId,
  tag: Schema.String,
  command: Schema.Json,
});

export const commandLogPgLayer = Layer.effect(
  CommandLog,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const findLoggedCommand = SqlSchema.findOneOption({
      Request: CommandId,
      Result: LoggedRow,
      execute: (commandId) =>
        database.drizzle
          .select({
            workspaceMemberId: commandLogTable.workspaceMemberId,
            tag: commandLogTable.tag,
            command: commandLogTable.command,
          })
          .from(commandLogTable)
          .where(
            and(
              eq(commandLogTable.workspaceId, workspaceActor.workspaceId),
              eq(commandLogTable.commandId, commandId)
            )
          )
          .limit(1)
          .execute(),
    });

    const insertLoggedCommand = SqlSchema.findOneOption({
      Request: InsertEntry,
      Result: Schema.Struct({ seq: Schema.Int }),
      execute: ({ commandId, workspaceMemberId, tag, command }) =>
        database.drizzle
          .insert(commandLogTable)
          .values({
            workspaceId: workspaceActor.workspaceId,
            workspaceMemberId,
            commandId,
            tag,
            command,
          })
          .onConflictDoNothing({
            target: [commandLogTable.workspaceId, commandLogTable.commandId],
          })
          .returning({ seq: commandLogTable.seq })
          .execute(),
    });

    return CommandLog.of({
      find: (commandId) => findLoggedCommand(commandId).pipe(Effect.orDie),
      append: (entry) =>
        insertLoggedCommand(entry).pipe(
          Effect.orDie,
          Effect.map(Option.isSome)
        ),
    });
  })
);
