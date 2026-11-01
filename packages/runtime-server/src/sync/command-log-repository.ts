import { commandLogTable, Database } from "@recount/db";
import { SyncCommand } from "@recount/domain/sync";
import { WorkspaceActor } from "@recount/kernel";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface CommandLogRepositoryShape {
  /**
   * Appends a Command for the acting member. Returns false when its `commandId` is already in the
   * log of the Workspace. The caller holds the Workspace's `CommandOrderLock`.
   */
  readonly insert: (command: SyncCommand) => Effect.Effect<boolean>;
}

export class CommandLogRepository extends Context.Service<
  CommandLogRepository,
  CommandLogRepositoryShape
>()("@recount/runtime-server/CommandLogRepository") {
  static readonly layer = Layer.effect(
    CommandLogRepository,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const insert = SqlSchema.findOneOption({
        Request: SyncCommand,
        Result: Schema.Struct({ seq: Schema.Int }),
        execute: (command) =>
          database.drizzle
            .insert(commandLogTable)
            .values({
              workspaceId: workspaceActor.workspaceId,
              workspaceMemberId: workspaceActor.workspaceMemberId,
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

      return CommandLogRepository.of({
        insert: (command) =>
          insert(command).pipe(Effect.map(Option.isSome), Effect.orDie),
      });
    })
  );
}
