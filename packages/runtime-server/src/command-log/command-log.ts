import { commandLogTable, Database } from "@recount/db";
import { WorkspaceCommand } from "@recount/domain/sync";
import type { WorkspaceCommandEnvelope } from "@recount/domain/sync";
import { CommandId, WorkspaceActor, WorkspaceMemberId } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import {
  Context,
  Effect,
  Layer,
  Option,
  Predicate,
  Redacted,
  Schema,
} from "effect";
import { SqlSchema } from "effect/sql";

const LoggedCommand = Schema.Struct({
  tag: Schema.String,
  workspaceMemberId: WorkspaceMemberId,
  result: Schema.NullOr(Schema.Json),
});

export type LoggedCommand = typeof LoggedCommand.Type;

const isJsonArray = (json: Schema.Json): json is Schema.JsonArray =>
  Array.isArray(json);

const isJsonObject = (json: Schema.Json): json is Schema.JsonObject =>
  Predicate.isObject(json);

// The entry keeps the Command's shape, so it still decodes, but never holds a secret.
const withoutSecrets = (
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- Walks any decoded Command beside its encoding.
  value: unknown,
  encoded: Schema.Json
): Schema.Json => {
  if (Redacted.isRedacted(value)) {
    return "<redacted>";
  }

  if (Array.isArray(value) && isJsonArray(encoded)) {
    const items: ReadonlyArray<unknown> = value;

    return encoded.map((item, index) => withoutSecrets(items[index], item));
  }

  if (Predicate.isObject(value) && isJsonObject(encoded)) {
    return Object.fromEntries(
      Object.entries(encoded).map(([key, item]) => [
        key,
        withoutSecrets(value[key], item),
      ])
    );
  }

  return encoded;
};

interface CommandLogShape {
  readonly find: (
    commandId: CommandId
  ) => Effect.Effect<Option.Option<LoggedCommand>>;
  /** Appends the Command, unless its id is already in the log; `false` then. */
  readonly append: (
    envelope: WorkspaceCommandEnvelope
  ) => Effect.Effect<boolean>;
  readonly saveResult: (
    commandId: CommandId,
    result: Schema.Json
  ) => Effect.Effect<void>;
}

/** The Workspace's record of every Command it applied, in order, and what each returned. */
export class CommandLog extends Context.Service<CommandLog, CommandLogShape>()(
  "@recount/runtime-server/CommandLog"
) {
  static readonly layer = Layer.effect(
    CommandLog,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      // The SQL layer passes the encoded Command id.
      const isLogged = (commandId: string) =>
        and(
          eq(commandLogTable.workspaceId, workspaceActor.workspaceId),
          eq(commandLogTable.commandId, commandId)
        );

      const findLogged = SqlSchema.findOneOption({
        Request: CommandId,
        Result: LoggedCommand,
        execute: (commandId) =>
          database.drizzle
            .select({
              tag: commandLogTable.tag,
              workspaceMemberId: commandLogTable.workspaceMemberId,
              result: commandLogTable.result,
            })
            .from(commandLogTable)
            .where(isLogged(commandId))
            .execute(),
      });

      // No row when the Command id is already in the log of the Workspace.
      const insertLogged = SqlSchema.findOneOption({
        Request: Schema.Struct({
          commandId: CommandId,
          tag: Schema.String,
          command: Schema.Unknown,
        }),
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

      const updateResult = SqlSchema.void({
        Request: Schema.Struct({ commandId: CommandId, result: Schema.Json }),
        execute: ({ commandId, result }) =>
          database.drizzle
            .update(commandLogTable)
            .set({ result })
            .where(isLogged(commandId))
            .execute(),
      });

      return CommandLog.of({
        find: (commandId) => findLogged(commandId).pipe(Effect.orDie),
        append: Effect.fn("CommandLog.append")(function* ({
          commandId,
          command,
        }) {
          const encoded = yield* Schema.encodeEffect(
            Schema.toCodecJson(WorkspaceCommand)
          )(command);

          const logged = yield* insertLogged({
            commandId,
            tag: command._tag,
            command: withoutSecrets(command, encoded),
          });

          return Option.isSome(logged);
        }, Effect.orDie),
        saveResult: (commandId, result) =>
          updateResult({ commandId, result }).pipe(Effect.orDie),
      });
    })
  );
}
