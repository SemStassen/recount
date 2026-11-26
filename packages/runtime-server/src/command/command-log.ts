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
  Schema,
  SchemaAST,
} from "effect";
import { SqlSchema } from "effect/sql";

const CommandJson = Schema.toCodecJson(CatalogueCommand);

const redactedSecret = "<redacted>";

const isSecret = (ast: SchemaAST.AST) => {
  const representation = ast.annotations?.representation;

  return (
    SchemaAST.isDeclaration(ast) &&
    Predicate.hasProperty(representation, "id") &&
    representation.id === "effect/schema/Redacted"
  );
};

/** Replaces every value that the schema declares `Redacted`. A union redacts what any member does. */
const redactSecrets = (
  ast: SchemaAST.AST,
  encoded: Schema.Json
): Schema.Json => {
  if (isSecret(ast)) {
    return redactedSecret;
  }

  if (SchemaAST.isUnion(ast)) {
    let redacted = encoded;

    for (const member of ast.types) {
      redacted = redactSecrets(member, redacted);
    }

    return redacted;
  }

  if (SchemaAST.isSuspend(ast)) {
    return redactSecrets(ast.thunk(), encoded);
  }

  if (
    encoded === null ||
    Predicate.isString(encoded) ||
    Predicate.isNumber(encoded) ||
    Predicate.isBoolean(encoded)
  ) {
    return encoded;
  }

  if (Array.isArray<Schema.Json>(encoded)) {
    if (!SchemaAST.isArrays(ast)) {
      return encoded;
    }

    return encoded.map((item, index) => {
      const element = ast.elements[index] ?? ast.rest[0];

      if (element === undefined) {
        return item;
      }

      return redactSecrets(element, item);
    });
  }

  if (!SchemaAST.isObjects(ast)) {
    return encoded;
  }

  const fields = new Map(
    ast.propertySignatures.map(({ name, type }) => [name, type])
  );

  return Object.fromEntries(
    Object.entries(encoded).map(([key, value]) => {
      const field = fields.get(key);

      if (field === undefined) {
        return [key, value];
      }

      return [key, redactSecrets(field, value)];
    })
  );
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

        return redactSecrets(commandCatalogue[command._tag].ast, encoded);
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
