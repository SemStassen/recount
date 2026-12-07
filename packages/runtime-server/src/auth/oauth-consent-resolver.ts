import { Database, oauthClientsTable, oauthConsentsTable } from "@recount/db";
import {
  capOauthScopes,
  parseOauthScopes,
  UserId,
  WorkspaceId,
} from "@recount/kernel";
import type { OauthScope } from "@recount/kernel";
import { and, eq, sql } from "drizzle-orm";
import { Array, Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface OauthConsentResolverShape {
  /** The token's scopes that every consent of the User for the client in the Workspace still covers. None when no consent is left or the client is disabled. */
  readonly capScopes: (params: {
    readonly clientId: string;
    readonly userId: UserId;
    readonly workspaceId: WorkspaceId;
    readonly scopes: ReadonlyArray<OauthScope>;
  }) => Effect.Effect<Option.Option<ReadonlyArray<OauthScope>>>;
}

/** An access token, and a token that a refresh mints, keep the scopes of the original grant until they expire. A consent is the User's current decision, so this lookup ends or narrows a grant at once. */
export class OauthConsentResolver extends Context.Service<
  OauthConsentResolver,
  OauthConsentResolverShape
>()("@recount/runtime-server/OauthConsentResolver") {
  static readonly layer = Layer.effect(
    OauthConsentResolver,
    Effect.gen(function* () {
      const database = yield* Database;

      const listConsentScopes = SqlSchema.findAll({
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
            .execute(),
      });

      return OauthConsentResolver.of({
        capScopes: Effect.fn("OauthConsentResolver.capScopes")(function* ({
          scopes,
          ...consentKey
        }) {
          const consents = yield* listConsentScopes(consentKey).pipe(
            Effect.orDie
          );

          if (!Array.isReadonlyArrayNonEmpty(consents)) {
            return Option.none();
          }

          let cappedScopes = scopes;

          for (const consent of consents) {
            cappedScopes = capOauthScopes(
              parseOauthScopes(consent.scopes.join(" ")),
              cappedScopes
            );
          }

          return Option.some(cappedScopes);
        }),
      });
    })
  );
}
