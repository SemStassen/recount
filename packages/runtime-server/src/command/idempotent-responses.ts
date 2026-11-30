import { Database, idempotentResponsesTable } from "@recount/db";
import {
  IdempotencyConflictError,
  IdempotencyExpiredError,
  IdempotencyKey,
  WorkspaceActor,
  WorkspaceMemberId,
} from "@recount/kernel";
import { and, eq, sql } from "drizzle-orm";
import {
  Context,
  DateTime,
  Duration,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";
import { SqlSchema } from "effect/sql";

const defaultResponseTtl = Duration.days(7);

export interface IdempotentResponseCodec<A> {
  readonly encode: (value: A) => Effect.Effect<Schema.Json | null>;
  readonly decode: (raw: Schema.Json | null) => Effect.Effect<A>;
}

/**
 * Builds a JSON codec for a stored response. Decoders ignore excess properties so an older worker
 * can replay a row that a newer worker stored with additive fields during a rolling deploy.
 */
export function makeResponseCodec<
  S extends Schema.Top & {
    readonly DecodingServices: never;
    readonly EncodingServices: never;
  },
>(schema: S): IdempotentResponseCodec<S["Type"]> {
  const JsonCodec = Schema.toCodecJson(schema);

  return {
    encode: (value) =>
      Schema.encodeUnknownEffect(JsonCodec)(value).pipe(
        Effect.map((encoded) => encoded ?? null),
        Effect.orDie
      ),
    decode: (raw) =>
      Schema.decodeEffect(JsonCodec)(raw, {
        onExcessProperty: "ignore",
      }).pipe(Effect.orDie),
  };
}

const KeyPresenceRow = Schema.Struct({
  present: Schema.Literal(1),
});

const InsertResponseRequest = Schema.Struct({
  idempotencyKey: IdempotencyKey,
  operation: Schema.String,
  response: Schema.NullOr(Schema.Json),
  expiresAt: Schema.DateTimeUtcFromDate,
});

const StoredResponse = Schema.Struct({
  workspaceMemberId: WorkspaceMemberId,
  operation: Schema.String,
  response: Schema.NullOr(Schema.Json),
  expiresAt: Schema.DateTimeUtcFromDate,
});

interface IdempotentResponsesShape {
  /** Checks whether `idempotencyKey` already exists for this Workspace via an indexed PK lookup. */
  readonly hasKey: (idempotencyKey: IdempotencyKey) => Effect.Effect<boolean>;
  /**
   * Returns the stored response for `idempotencyKey` if the same member sent it for the same
   * `operation` within its TTL. Another member or operation fails with `IdempotencyConflictError`;
   * an expired row fails with `IdempotencyExpiredError` without running the operation again.
   */
  readonly find: <A>(params: {
    readonly idempotencyKey: IdempotencyKey;
    readonly operation: string;
    readonly codec: IdempotentResponseCodec<A>;
  }) => Effect.Effect<
    Option.Option<A>,
    IdempotencyConflictError | IdempotencyExpiredError
  >;
  /** Encodes and stores the response with its TTL, returning the stored JSON. */
  readonly store: <A>(params: {
    readonly idempotencyKey: IdempotencyKey;
    readonly operation: string;
    readonly codec: IdempotentResponseCodec<A>;
    readonly value: A;
    readonly ttl?: Duration.Input | undefined;
  }) => Effect.Effect<Schema.Json | null>;
}

export class IdempotentResponses extends Context.Service<
  IdempotentResponses,
  IdempotentResponsesShape
>()("@recount/runtime-server/IdempotentResponses") {
  static readonly layer = Layer.effect(
    IdempotentResponses,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const findKeyPresence = SqlSchema.findOneOption({
        Request: IdempotencyKey,
        Result: KeyPresenceRow,
        execute: (idempotencyKey) =>
          database.drizzle
            .select({ present: sql<1>`1` })
            .from(idempotentResponsesTable)
            .where(
              and(
                eq(
                  idempotentResponsesTable.workspaceId,
                  workspaceActor.workspaceId
                ),
                eq(idempotentResponsesTable.idempotencyKey, idempotencyKey)
              )
            )
            .limit(1)
            .execute(),
      });

      const insertResponse = SqlSchema.void({
        Request: InsertResponseRequest,
        execute: (entry) =>
          database.drizzle
            .insert(idempotentResponsesTable)
            .values({
              ...entry,
              responseVersion: 1,
              workspaceId: workspaceActor.workspaceId,
              workspaceMemberId: workspaceActor.workspaceMemberId,
            })
            .execute(),
      });

      const findResponse = SqlSchema.findOneOption({
        Request: IdempotencyKey,
        Result: StoredResponse,
        execute: (idempotencyKey) =>
          database.drizzle
            .select({
              workspaceMemberId: idempotentResponsesTable.workspaceMemberId,
              operation: idempotentResponsesTable.operation,
              response: idempotentResponsesTable.response,
              expiresAt: idempotentResponsesTable.expiresAt,
            })
            .from(idempotentResponsesTable)
            .where(
              and(
                eq(
                  idempotentResponsesTable.workspaceId,
                  workspaceActor.workspaceId
                ),
                eq(idempotentResponsesTable.idempotencyKey, idempotencyKey)
              )
            )
            .limit(1)
            .execute(),
      });

      const hasKey = Effect.fn("IdempotentResponses.hasKey")(function* (
        idempotencyKey: IdempotencyKey
      ) {
        return Option.isSome(
          yield* findKeyPresence(idempotencyKey).pipe(Effect.orDie)
        );
      });

      const find = Effect.fn("IdempotentResponses.find")(function* <A>({
        idempotencyKey,
        operation,
        codec,
      }: {
        readonly idempotencyKey: IdempotencyKey;
        readonly operation: string;
        readonly codec: IdempotentResponseCodec<A>;
      }) {
        const maybeEntry = yield* findResponse(idempotencyKey).pipe(
          Effect.orDie
        );

        if (Option.isNone(maybeEntry)) {
          return Option.none();
        }

        const entry = maybeEntry.value;

        if (
          entry.workspaceMemberId !== workspaceActor.workspaceMemberId ||
          entry.operation !== operation
        ) {
          yield* Effect.logWarning(
            "Idempotency key conflicted with a previously stored response"
          ).pipe(Effect.annotateLogs({ idempotencyKey, operation }));

          return yield* new IdempotencyConflictError({ idempotencyKey });
        }

        const now = yield* DateTime.now;

        if (DateTime.isLessThanOrEqualTo(entry.expiresAt, now)) {
          return yield* new IdempotencyExpiredError({ idempotencyKey });
        }

        return Option.some(yield* codec.decode(entry.response));
      });

      const store = Effect.fn("IdempotentResponses.store")(function* <A>({
        idempotencyKey,
        operation,
        codec,
        value,
        ttl,
      }: {
        readonly idempotencyKey: IdempotencyKey;
        readonly operation: string;
        readonly codec: IdempotentResponseCodec<A>;
        readonly value: A;
        readonly ttl?: Duration.Input | undefined;
      }) {
        const encoded = yield* codec.encode(value);
        const now = yield* DateTime.now;

        yield* insertResponse({
          idempotencyKey,
          operation,
          response: encoded,
          expiresAt: DateTime.addDuration(now, ttl ?? defaultResponseTtl),
        }).pipe(Effect.orDie);

        return encoded;
      });

      return IdempotentResponses.of({ hasKey, find, store });
    })
  );
}
