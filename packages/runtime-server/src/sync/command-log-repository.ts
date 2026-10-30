import { commandLogTable, Database } from "@recount/db";
import { WorkspaceCommand } from "@recount/domain/sync";
import { CommandId, WorkspaceActor } from "@recount/kernel";
import { and, eq, sql } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

const CommandLogSeq = Schema.Struct({ seq: Schema.Int });

interface CommandLogRepositoryShape {
  /**
   * Appends a Command for the acting member. Returns none when its `commandId` is already in the
   * log of the Workspace. The appends of one Workspace run one at a time until their transactions end, so `seq`
   * increases in commit order within a Workspace and a reader at a position misses nothing.
   */
  readonly insert: (
    command: WorkspaceCommand
  ) => Effect.Effect<Option.Option<number>>;
  readonly getSeq: (commandId: CommandId) => Effect.Effect<number>;
}

export class CommandLogRepository extends Context.Service<
  CommandLogRepository,
  CommandLogRepositoryShape
>()("@recount/runtime-server/CommandLogRepository") {
  static readonly layer = Layer.effect(
    CommandLogRepository,
    Effect.gen(function* () {
      const database = yield* Database;
      const actor = yield* WorkspaceActor;

      const insert = SqlSchema.findOneOption({
        Request: WorkspaceCommand,
        Result: CommandLogSeq,
        execute: (command) =>
          database.drizzle
            .insert(commandLogTable)
            .values({
              workspaceId: actor.workspaceId,
              workspaceMemberId: actor.workspaceMemberId,
              commandId: command.commandId,
              tag: command._tag,
              input: command.input,
            })
            .onConflictDoNothing({
              target: [commandLogTable.workspaceId, commandLogTable.commandId],
            })
            .returning({ seq: commandLogTable.seq })
            .execute(),
      });

      const getSeq = SqlSchema.findOne({
        Request: CommandId,
        Result: CommandLogSeq,
        execute: (commandId) =>
          database.drizzle
            .select({ seq: commandLogTable.seq })
            .from(commandLogTable)
            .where(
              and(
                eq(commandLogTable.commandId, commandId),
                eq(commandLogTable.workspaceId, actor.workspaceId)
              )
            )
            .execute(),
      });

      // The lock is released when the transaction ends.
      const lockWorkspaceLog = database.drizzle
        .execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${`command-log:${actor.workspaceId}`}, 0))`
        )
        .pipe(Effect.orDie);

      return CommandLogRepository.of({
        insert: (command) =>
          lockWorkspaceLog.pipe(
            Effect.andThen(insert(command)),
            Effect.map(Option.map(({ seq }) => seq)),
            Effect.orDie
          ),
        getSeq: (commandId) =>
          getSeq(commandId).pipe(
            Effect.map(({ seq }) => seq),
            Effect.orDie
          ),
      });
    })
  );
}
