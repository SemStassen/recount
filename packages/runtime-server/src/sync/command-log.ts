import { commandLogTable, Database } from "@recount/db";
import { SyncCommand } from "@recount/domain/sync";
import type { SyncCommandEnvelope } from "@recount/domain/sync";
import { CommandId, WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

type CommandLogStatus = "Inserted" | "Duplicate" | "Conflict";

const SyncCommandJson = Schema.toCodecJson(SyncCommand);

const InsertEntryRequest = Schema.Struct({
  commandId: CommandId,
  tag: Schema.String,
  command: Schema.Json,
});

const ReplayMatchRequest = Schema.Struct({
  commandId: CommandId,
  tag: Schema.String,
});

interface CommandLogShape {
  readonly append: (
    envelope: SyncCommandEnvelope
  ) => Effect.Effect<CommandLogStatus>;
}

export class CommandLog extends Context.Service<CommandLog, CommandLogShape>()(
  "@recount/runtime-server/CommandLog"
) {
  static readonly layer = Layer.effect(
    CommandLog,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const insertEntry = SqlSchema.findOneOption({
        Request: InsertEntryRequest,
        Result: Schema.Struct({ seq: Schema.Int }),
        execute: ({ commandId, tag, command }) =>
          database.drizzle
            .insert(commandLogTable)
            .values({
              workspaceId: workspaceActor.workspaceId,
              workspaceMemberId: workspaceActor.workspaceMemberId,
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
        Request: ReplayMatchRequest,
        Result: Schema.Struct({ seq: Schema.Int }),
        execute: ({ commandId, tag }) =>
          database.drizzle
            .select({ seq: commandLogTable.seq })
            .from(commandLogTable)
            .where(
              and(
                eq(commandLogTable.workspaceId, workspaceActor.workspaceId),
                eq(commandLogTable.commandId, commandId),
                eq(
                  commandLogTable.workspaceMemberId,
                  workspaceActor.workspaceMemberId
                ),
                eq(commandLogTable.tag, tag)
              )
            )
            .limit(1)
            .execute(),
      });

      return CommandLog.of({
        append: Effect.fn("CommandLog.append")(function* ({
          commandId,
          command,
        }) {
          const encodedCommand =
            yield* Schema.encodeEffect(SyncCommandJson)(command);

          const tag = command._tag;

          const inserted = yield* insertEntry({
            commandId,
            tag,
            command: encodedCommand,
          });

          if (Option.isSome(inserted)) {
            return "Inserted";
          }

          const matched = yield* findMatchingReplay({ commandId, tag });

          if (Option.isSome(matched)) {
            return "Duplicate";
          }

          yield* Effect.logWarning(
            "Sync Command id conflicted with a previously logged Command"
          ).pipe(
            Effect.annotateLogs({
              commandId,
              commandTag: tag,
            })
          );

          return "Conflict";
        }, Effect.orDie),
      });
    })
  );
}
