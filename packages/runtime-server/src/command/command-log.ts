import { commandLogTable, Database } from "@recount/db";
import {
  WorkspaceCommand,
  workspaceCommandsByTag,
} from "@recount/domain/command";
import type {
  CommandEnvelopeOf,
  CommandResultOf,
} from "@recount/domain/command";
import {
  ActorVia,
  CommandConflictError,
  CommandId,
  WorkspaceActor,
  WorkspaceMemberId,
} from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { toRedactedJsonCodec } from "./redact-secrets.ts";

const CommandJson = toRedactedJsonCodec(WorkspaceCommand);

const encodeCommand = (command: WorkspaceCommand) =>
  Schema.encodeEffect(CommandJson)(command).pipe(Effect.orDie);

const resultJson = (command: WorkspaceCommand) =>
  Schema.toCodecJson(workspaceCommandsByTag[command._tag].success);

function decodeResult<Command extends WorkspaceCommand>(
  command: Command,
  encoded: Schema.Json | null
): Effect.Effect<CommandResultOf<Command>>;
function decodeResult(
  command: WorkspaceCommand,
  encoded: Schema.Json | null
): Effect.Effect<unknown> {
  return Schema.decodeEffect(resultJson(command))(encoded).pipe(Effect.orDie);
}

const InsertEntryRequest = Schema.Struct({
  commandId: CommandId,
  tag: Schema.String,
  command: Schema.Json,
  via: ActorVia,
  result: Schema.NullOr(Schema.Json),
});

const LoggedEntry = Schema.Struct({
  workspaceMemberId: WorkspaceMemberId,
  tag: Schema.String,
  result: Schema.NullOr(Schema.Json),
});

interface CommandLogShape {
  /**
   * The stored result of the Command that the envelope's id names, if the same member sent it
   * under the same tag. The id under another tag or member fails with `CommandConflictError`.
   */
  readonly find: <Command extends WorkspaceCommand>(
    envelope: CommandEnvelopeOf<Command>
  ) => Effect.Effect<
    Option.Option<CommandResultOf<Command>>,
    CommandConflictError
  >;
  /**
   * Logs the Command with its result and returns the result as the log holds it, so the first
   * call answers with the value that a replay answers with.
   */
  readonly append: <Command extends WorkspaceCommand>(
    envelope: CommandEnvelopeOf<Command>,
    result: CommandResultOf<Command>
  ) => Effect.Effect<CommandResultOf<Command>>;
}

export class CommandLog extends Context.Service<CommandLog, CommandLogShape>()(
  "@recount/runtime-server/CommandLog"
) {
  static readonly layer = Layer.effect(
    CommandLog,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const insertEntry = SqlSchema.void({
        Request: InsertEntryRequest,
        execute: (entry) =>
          database.drizzle
            .insert(commandLogTable)
            .values({
              ...entry,
              workspaceId: workspaceActor.workspaceId,
              workspaceMemberId: workspaceActor.workspaceMemberId,
            })
            .execute(),
      });

      const findEntry = SqlSchema.findOneOption({
        Request: CommandId,
        Result: LoggedEntry,
        execute: (commandId) =>
          database.drizzle
            .select({
              workspaceMemberId: commandLogTable.workspaceMemberId,
              tag: commandLogTable.tag,
              result: commandLogTable.result,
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

      const find = Effect.fn("CommandLog.find")(function* <
        Command extends WorkspaceCommand,
      >({ commandId, command }: CommandEnvelopeOf<Command>) {
        const maybeEntry = yield* findEntry(commandId).pipe(Effect.orDie);

        if (Option.isNone(maybeEntry)) {
          return Option.none();
        }

        const entry = maybeEntry.value;

        if (
          entry.workspaceMemberId === workspaceActor.workspaceMemberId &&
          entry.tag === command._tag
        ) {
          return Option.some(yield* decodeResult(command, entry.result));
        }

        yield* Effect.logWarning(
          "Command id conflicted with a previously logged Command"
        ).pipe(Effect.annotateLogs({ commandId, commandTag: command._tag }));

        return yield* new CommandConflictError({ commandId });
      });

      const append = Effect.fn("CommandLog.append")(function* <
        Command extends WorkspaceCommand,
      >(
        { commandId, command }: CommandEnvelopeOf<Command>,
        result: CommandResultOf<Command>
      ) {
        const encodedResult =
          (yield* Schema.encodeUnknownEffect(resultJson(command))(result).pipe(
            Effect.orDie
          )) ?? null;

        yield* insertEntry({
          commandId,
          tag: command._tag,
          command: yield* encodeCommand(command),
          via: workspaceActor.via,
          result: encodedResult,
        }).pipe(Effect.orDie);

        return yield* decodeResult(command, encodedResult);
      });

      return CommandLog.of({ find, append });
    })
  );
}
