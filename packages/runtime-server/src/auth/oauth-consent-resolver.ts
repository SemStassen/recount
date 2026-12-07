import { Database, oauthClientsTable, oauthConsentsTable } from "@recount/db";
import { parseOauthScopes, UserId, WorkspaceId } from "@recount/kernel";
import type { OauthScope } from "@recount/kernel";
import { and, eq, sql } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface OauthConsentResolverShape {
  /** The scopes that the User still consents to for the client in the Workspace. None when the consent is gone or the client is disabled. */
  readonly resolve: (params: {
    readonly clientId: string;
    readonly userId: UserId;
    readonly workspaceId: WorkspaceId;
  }) => Effect.Effect<Option.Option<ReadonlyArray<OauthScope>>>;
}

/** An access token stays valid until it expires. This lookup lets a revoked consent or a disabled client end a grant at once. */
export class OauthConsentResolver extends Context.Service<
  OauthConsentResolver,
  OauthConsentResolverShape
>()("@recount/runtime-server/OauthConsentResolver") {
  static readonly layer = Layer.effect(
    OauthConsentResolver,
    Effect.gen(function* () {
      const database = yield* Database;

      const findConsentScopes = SqlSchema.findOneOption({
        Request: Schema.Struct({
          clientId: Schema.String,
          userId: UserId,
          workspaceId: WorkspaceId,
        }),
        Result: Schema.Struct({ scopes: Schema.Array(Schema.String) }),
        execute: ({ clientId, userId, workspaceId }) =>
          database.drizzle
            .select({ scopes: oauthConsentsTable.scopes })
            .from(oauthConsentsTable)
            .innerJoin(
              oauthClientsTable,
              eq(oauthClientsTable.clientId, oauthConsentsTable.clientId)
            )
            .where(
              and(
                eq(oauthConsentsTable.clientId, clientId),
                eq(oauthConsentsTable.userId, userId),
                eq(oauthConsentsTable.referenceId, workspaceId),
                sql`${oauthClientsTable.isDisabled} is not true`
              )
            )
            .limit(1)
            .execute(),
      });

      return OauthConsentResolver.of({
        resolve: Effect.fn("OauthConsentResolver.resolve")(function* (params) {
          const maybeConsent = yield* findConsentScopes(params).pipe(
            Effect.orDie
          );

          return Option.map(maybeConsent, ({ scopes }) =>
            parseOauthScopes(scopes.join(" "))
          );
        }),
      });
    })
  );
}
