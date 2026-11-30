import { Database, idempotentResponsesTable } from "@recount/db";
import type { ResultUpcaster } from "@recount/kernel";
import {
  IdempotencyConflictError,
  IdempotencyExpiredError,
  IdempotencyKey,
  WorkspaceActor,
  WorkspaceMemberId,
} from "@recount/kernel";
import { and, eq } from "drizzle-orm";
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
  readonly version: number;
  readonly encode: (value: A) => Effect.Effect<Schema.Json | null>;
  readonly decode: (
    raw: Schema.Json | null,
    storedVersion: number
  ) => Effect.Effect<A>;
}

/**
 * Builds a versioned JSON codec for a stored response. Older rows run through `upcast` before
 * decoding; newer additive fields are ignored so a v1 worker can replay a v2 row during a rolling
 * deploy.
 */
export function makeVersionedResponseCodec<
  S extends Schema.Top & {
    readonly DecodingServices: never;
    readonly EncodingServices: never;
  },
>({
  schema,
  version = 1,
  upcast,
}: {
  readonly schema: S;
  readonly version?: number;
  readonly upcast?: ResultUpcaster | undefined;
}): IdempotentResponseCodec<S["Type"]> {
  const JsonCodec = Schema.toCodecJson(schema);

  return {
    version,
    encode: (value) =>
      Schema.encodeUnknownEffect(JsonCodec)(value).pipe(
        Effect.map((encoded) => encoded ?? null),
        Effect.orDie
      ),
    decode: (raw, storedVersion) => {
      let normalized: Schema.Json = raw;

      if (storedVersion < version) {
        if (upcast === undefined) {
          return Effect.die(
            new Error(
              `Missing result upcaster from version ${storedVersion} to ${version}.`
            )
          );
        }

        normalized = upcast(storedVersion, raw);
      }

      return Schema.decodeEffect(JsonCodec)(normalized, {
        onExcessProperty: "ignore",
      }).pipe(Effect.orDie);
    },
  };
}

const InsertResponseRequest = Schema.Struct({
  idempotencyKey: IdempotencyKey,
  operation: Schema.String,
  responseVersion: Schema.Int,
  response: Schema.NullOr(Schema.Json),
  expiresAt: Schema.DateTimeUtcFromDate,
});

const StoredResponse = Schema.Struct({
  workspaceMemberId: WorkspaceMemberId,
  operation: Schema.String,
  responseVersion: Schema.Int,
  response: Schema.NullOr(Schema.Json),
  expiresAt: Schema.DateTimeUtcFromDate,
});

interface IdempotentResponsesShape {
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
  /** Encodes and stores the response with its version and TTL, returning the stored JSON. */
  readonly store: <A>(params: {
    readonly idempotencyKey: IdempotencyKey;
    readonly operation: string;
    readonly codec: IdempotentResponseCodec<A>;
    readonly value: A;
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

      const insertResponse = SqlSchema.void({
        Request: InsertResponseRequest,
        execute: (entry) =>
          database.drizzle
            .insert(idempotentResponsesTable)
            .values({
              ...entry,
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
              responseVersion: idempotentResponsesTable.responseVersion,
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

        return Option.some(
          yield* codec.decode(entry.response, entry.responseVersion)
        );
      });

      const store = Effect.fn("IdempotentResponses.store")(function* <A>({
        idempotencyKey,
        operation,
        codec,
        value,
      }: {
        readonly idempotencyKey: IdempotencyKey;
        readonly operation: string;
        readonly codec: IdempotentResponseCodec<A>;
        readonly value: A;
      }) {
        const encoded = yield* codec.encode(value);
        const now = yield* DateTime.now;

        yield* insertResponse({
          idempotencyKey,
          operation,
          responseVersion: codec.version,
          response: encoded,
          expiresAt: DateTime.addDuration(now, defaultResponseTtl),
        }).pipe(Effect.orDie);

        return encoded;
      });

      return IdempotentResponses.of({ find, store });
    })
  );
}
