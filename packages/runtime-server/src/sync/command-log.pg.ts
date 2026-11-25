import { commandLogTable, Database } from "@recount/db";
import { CommandId, WorkspaceActor, WorkspaceMemberId } from "@recount/kernel";
import { and, eq, sql } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

type CommandLogAppendResult = "inserted" | "duplicate" | "conflict";

interface CommandLogEntry {
  readonly commandId: CommandId;
  readonly workspaceMemberId: WorkspaceMemberId;
  readonly tag: string;
  readonly command: Schema.Json;
}

interface CommandLogShape {
  readonly append: (
    entry: CommandLogEntry
  ) => Effect.Effect<CommandLogAppendResult>;
}

const EntrySchema = Schema.Struct({
  commandId: CommandId,
  workspaceMemberId: WorkspaceMemberId,
  tag: Schema.String,
  command: Schema.Json,
});

export class CommandLog extends Context.Service<CommandLog, CommandLogShape>()(
  "@recount/runtime-server/CommandLog"
) {
  static readonly layer = Layer.effect(
    CommandLog,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const insertEntry = SqlSchema.findOneOption({
        Request: EntrySchema,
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

      const findMatchingReplay = SqlSchema.findOneOption({
        Request: EntrySchema,
        Result: Schema.Struct({ seq: Schema.Int }),
        execute: ({ commandId, workspaceMemberId, tag, command }) =>
          database.drizzle
            .select({ seq: commandLogTable.seq })
            .from(commandLogTable)
            .where(
              and(
                eq(commandLogTable.workspaceId, workspaceActor.workspaceId),
                eq(commandLogTable.commandId, commandId),
                eq(commandLogTable.workspaceMemberId, workspaceMemberId),
                eq(commandLogTable.tag, tag),
                sql`${commandLogTable.command} = ${JSON.stringify(command)}::jsonb`
              )
            )
            .limit(1)
            .execute(),
      });

      return CommandLog.of({
        append: Effect.fn("CommandLog.append")(function* (entry) {
          const inserted = yield* insertEntry(entry);

          if (Option.isSome(inserted)) {
            return "inserted";
          }

          const matched = yield* findMatchingReplay(entry);

          return Option.isSome(matched) ? "duplicate" : "conflict";
        }, Effect.orDie),
      });
    })
  );
}
