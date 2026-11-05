import { UserId, WorkspaceId, WorkspaceInvitationId } from "@recount/kernel";
import { sql } from "drizzle-orm";
import { Context, Effect, Option, Schema } from "effect";
import type { SqlClient } from "effect/sql";

/**
 * What the row-level security policies let a statement see. See
 * docs/adr/0014-postgres-enforces-workspace-isolation.md.
 */
export const DatabaseScope = Schema.Union([
  Schema.TaggedStruct("Workspace", { workspaceId: WorkspaceId }),
  Schema.TaggedStruct("User", { userId: UserId }),
  Schema.TaggedStruct("WorkspaceInvitation", {
    workspaceInvitationId: WorkspaceInvitationId,
  }),
]).pipe(Schema.toTaggedUnion("_tag"));

export type DatabaseScope = typeof DatabaseScope.Type;

/** The scope of the statements in this fiber. Without one, no Workspace-scoped row is visible. */
const CurrentDatabaseScope = Context.Reference<Option.Option<DatabaseScope>>(
  "@recount/db/CurrentDatabaseScope",
  { defaultValue: Option.none }
);

/** Runs an effect's statements in a scope. */
export const withDatabaseScope =
  (scope: DatabaseScope) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    Effect.provideService(effect, CurrentDatabaseScope, Option.some(scope));

const scopeSettings = {
  Workspace: "app.workspace_id",
  User: "app.user_id",
  WorkspaceInvitation: "app.workspace_invitation_id",
} as const satisfies Record<DatabaseScope["_tag"], string>;

/**
 * The scope's ID for a policy, or null in another scope. The subquery lets
 * Postgres read the setting once for each statement, not once for each row.
 */
export const currentScopeId = (tag: DatabaseScope["_tag"]) =>
  sql.raw(
    `(select nullif(current_setting('${scopeSettings[tag]}', true), '')::uuid)`
  );

// Sets every setting, so a scope also clears the one before it in the same transaction.
const setScopeSql = `select ${Object.values(scopeSettings)
  .map((setting, index) => `set_config('${setting}', $${index + 1}, true)`)
  .join(", ")}`;

const scopeIdOf = DatabaseScope.match({
  Workspace: ({ workspaceId }) => workspaceId,
  User: ({ userId }) => userId,
  WorkspaceInvitation: ({ workspaceInvitationId }) => workspaceInvitationId,
});

const scopeValues = (scope: DatabaseScope) =>
  Object.keys(scopeSettings).map((tag) =>
    tag === scope._tag ? scopeIdOf(scope) : ""
  );

/**
 * Wraps a client for each bound scope, so that each statement sets its scope
 * first. The scope is the fiber's `CurrentDatabaseScope`, or else the bound
 * scope.
 *
 * Hyperdrive pools connections per transaction, so a setting lives only inside
 * one transaction. The first scoped statement of a transaction sets the scope,
 * and `transactionSettings` remembers it for the statements after it. A
 * statement outside a transaction runs in a transaction of its own.
 */
export const makeScopedSqlClient = <Client extends SqlClient.SqlClient>(
  client: Client
) => {
  // Shared by every scope of this client, because they share its transactions.
  const transactionSettings = new WeakMap<
    SqlClient.TransactionConnection.Service,
    string
  >();

  // Each transaction and savepoint has its own connection tuple.
  const setScope = Effect.fnUntraced(function* (scope: DatabaseScope) {
    const transaction = yield* Effect.serviceOption(client.transactionService);
    const values = scopeValues(scope);
    const key = values.join(",");

    if (
      Option.isSome(transaction) &&
      transactionSettings.get(transaction.value) === key
    ) {
      return;
    }

    yield* client.unsafe(setScopeSql, values);

    if (Option.isSome(transaction)) {
      transactionSettings.set(transaction.value, key);
    }
  });

  return (boundScope: Option.Option<DatabaseScope>): Client => {
    const scopeOfFiber = Effect.map(
      CurrentDatabaseScope,
      (currentDatabaseScope) =>
        Option.orElse(currentDatabaseScope, () => boundScope)
    );

    const inScope = Effect.fnUntraced(function* <A, E, R>(
      effect: Effect.Effect<A, E, R>
    ) {
      const scope = yield* scopeOfFiber;

      if (Option.isNone(scope)) {
        return yield* effect;
      }

      const scoped = Effect.andThen(setScope(scope.value), effect);

      const transaction = yield* Effect.serviceOption(
        client.transactionService
      );

      return yield* Option.isSome(transaction)
        ? scoped
        : client.withTransaction(scoped);
    });

    const unsafe = (statementSql: string, params?: ReadonlyArray<unknown>) => {
      const statement = client.unsafe(statementSql, params);

      return Object.assign(inScope(statement), {
        values: inScope(statement.values),
        raw: inScope(statement.raw),
        withoutTransform: inScope(statement.withoutTransform),
      });
    };

    // SAFETY: Drizzle runs every statement through `unsafe`, and it reads only
    // `values`, `raw` and `withoutTransform` from a statement. A Drizzle upgrade
    // that uses another statement member finds it missing and fails.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- See SAFETY above.
    return Object.assign(Object.create(client), { unsafe }) as Client;
  };
};
