import { commandLogTable, Database } from "@recount/db";
import { CatalogueCommand, commandCatalogue } from "@recount/domain/command";
import type {
  CommandEnvelope,
  CommandEnvelopeOf,
  CommandResult,
} from "@recount/domain/command";
import {
  ActorVia,
  CommandConflictError,
  CommandId,
  WorkspaceActor,
  WorkspaceMemberId,
} from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import {
  Array,
  Context,
  Effect,
  Layer,
  Option,
  Predicate,
  Record,
  Redacted,
  Schema,
} from "effect";
import { SqlSchema } from "effect/sql";

const CommandJson = Schema.toCodecJson(CatalogueCommand);

const redactedSecret = "<redacted>";

/**
 * The plaintext of every `Redacted` value in a decoded Command, wherever it sits. A decoded value
 * can refer to itself, as a normalized `BigDecimal` does, so each object is visited once.
 */
const secretsOf = (command: CatalogueCommand): ReadonlyArray<unknown> => {
  const secrets: Array<unknown> = [];
  const pending: Array<unknown> = [command];
  const visited = new Set<unknown>();

  while (pending.length > 0) {
    const value = pending.pop();

    if (Redacted.isRedacted(value)) {
      secrets.push(Redacted.value(value));
    } else if (Predicate.isObjectOrArray(value) && !visited.has(value)) {
      visited.add(value);

      pending.push(
        ...(Predicate.isIterable(value) ? value : Object.values(value))
      );
    }
  }

  return secrets;
};

const redactSecrets = (
  secrets: ReadonlyArray<string>,
  encoded: Schema.Json
): Schema.Json => {
  if (Predicate.isString(encoded)) {
    if (secrets.includes(encoded)) {
      return redactedSecret;
    }

    return encoded;
  }

  if (
    encoded === null ||
    Predicate.isNumber(encoded) ||
    Predicate.isBoolean(encoded)
  ) {
    return encoded;
  }

  if (Array.isArray<Schema.Json>(encoded)) {
    return encoded.map((item) => redactSecrets(secrets, item));
  }

  return Record.map(encoded, (item) => redactSecrets(secrets, item));
};

/**
 * Replaces every encoded value that is a secret of the Command, and dies when a secret is left in
 * what the log would store, such as one that the Command's encoding folds into a longer string.
 */
const redactedCommand = (
  command: CatalogueCommand,
  encoded: Schema.Json
): Effect.Effect<Schema.Json> => {
  const secrets = secretsOf(command);

  if (!secrets.every(Predicate.isString)) {
    return Effect.die(
      new Error(`${command._tag} holds a secret that is not a string`)
    );
  }

  const redacted = redactSecrets(secrets, encoded);
  const stored = JSON.stringify(redacted);

  if (
    secrets.some((secret) =>
      stored.includes(JSON.stringify(secret).slice(1, -1))
    )
  ) {
    return Effect.die(
      new Error(`A secret of ${command._tag} would enter the Command Log`)
    );
  }

  return Effect.succeed(redacted);
};

const resultJson = (command: CatalogueCommand) =>
  Schema.toCodecJson(commandCatalogue[command._tag].success);

const decodeResult = (command: CatalogueCommand, encoded: Schema.Json | null) =>
  Schema.decodeEffect(resultJson(command))(encoded).pipe(Effect.orDie);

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
  readonly find: <Command extends CatalogueCommand>(
    envelope: CommandEnvelopeOf<Command>
  ) => Effect.Effect<
    Option.Option<CommandResult<Command>>,
    CommandConflictError
  >;
  /**
   * Logs the Command with its result and returns the result as the log holds it, so the first
   * call answers with the value that a replay answers with.
   */
  readonly append: <Command extends CatalogueCommand>(
    envelope: CommandEnvelopeOf<Command>,
    result: CommandResult<Command>
  ) => Effect.Effect<CommandResult<Command>>;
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

      const encodeCommand = Effect.fnUntraced(function* (
        command: CatalogueCommand
      ) {
        const encoded = yield* Schema.encodeEffect(CommandJson)(command);

        return yield* redactedCommand(command, encoded);
      }, Effect.orDie);

      const findLogged = Effect.fn("CommandLog.find")(function* ({
        commandId,
        command,
      }: CommandEnvelope) {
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

      const appendLogged = Effect.fn("CommandLog.append")(function* (
        { commandId, command }: CommandEnvelope,
        result: CommandResult<CatalogueCommand>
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

      function find<Command extends CatalogueCommand>(
        envelope: CommandEnvelopeOf<Command>
      ): Effect.Effect<
        Option.Option<CommandResult<Command>>,
        CommandConflictError
      >;
      function find(
        envelope: CommandEnvelope
      ): Effect.Effect<Option.Option<unknown>, CommandConflictError> {
        return findLogged(envelope);
      }

      function append<Command extends CatalogueCommand>(
        envelope: CommandEnvelopeOf<Command>,
        result: CommandResult<Command>
      ): Effect.Effect<CommandResult<Command>>;
      function append(
        envelope: CommandEnvelope,
        result: CommandResult<CatalogueCommand>
      ): Effect.Effect<unknown> {
        return appendLogged(envelope, result);
      }

      return CommandLog.of({ find, append });
    })
  );
}
