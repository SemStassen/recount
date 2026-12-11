import { extendOAuthProvider } from "@better-auth/oauth-provider";
import type { OAuthConsent } from "@better-auth/oauth-provider";
import type { BetterAuthPlugin } from "better-auth";
import {
  APIError,
  createAuthEndpoint,
  createAuthMiddleware,
  sessionMiddleware,
} from "better-auth/api";
import { Schema } from "effect";

export const oauthConsentIdClaim = "urn:recount:consent_id" as const;

export const oauthConsentPlugin = {
  id: "recount-oauth-consent",
  init: (context) => {
    extendOAuthProvider(context, {
      claims: {
        accessToken: async ({ ctx, user, client, scopes, referenceId }) => {
          if (user == null || referenceId === undefined) {
            throw new APIError("FORBIDDEN");
          }

          const consent = await ctx.context.adapter.findOne<
            OAuthConsent<ReadonlyArray<string>>
          >({
            model: "oauthConsent",
            where: [
              { field: "userId", value: user.id },
              { field: "clientId", value: client.clientId },
              { field: "referenceId", value: referenceId },
            ],
          });

          if (
            consent === null ||
            !scopes.every((scope) => consent.scopes.includes(scope))
          ) {
            throw new APIError("FORBIDDEN");
          }

          return { [oauthConsentIdClaim]: consent.id };
        },
      },
    });
  },
  hooks: {
    before: [
      {
        // Only resource-bound access tokens run the approval check above. Without a resource,
        // Better Auth issues an opaque token instead.
        matcher: (context) => context.path === "/oauth2/authorize",
        // oxlint-disable-next-line require-await -- Better Auth requires middleware handlers to return a Promise.
        handler: createAuthMiddleware(async (ctx) => {
          if (ctx.query?.resource === undefined) {
            throw new APIError("BAD_REQUEST", {
              error: "invalid_target",
              error_description: "resource is required",
            });
          }
        }),
      },
    ],
  },
  endpoints: {
    revokeOauthConsent: createAuthEndpoint(
      "/oauth2/revoke-consent",
      {
        method: "POST",
        body: Schema.toStandardSchemaV1(Schema.Struct({ id: Schema.String })),
        use: [sessionMiddleware],
      },
      async (ctx) => {
        await ctx.context.adapter.transaction(async (adapter) => {
          const consent = await adapter.findOne<
            OAuthConsent<ReadonlyArray<string>>
          >({
            model: "oauthConsent",
            where: [
              { field: "id", value: ctx.body.id },
              { field: "userId", value: ctx.context.session.user.id },
            ],
          });

          if (consent === null) {
            return;
          }

          const where = [
            { field: "userId", value: ctx.context.session.user.id },
            { field: "clientId", value: consent.clientId },
            { field: "referenceId", value: consent.referenceId ?? null },
          ];

          await adapter.deleteMany({ model: "oauthAccessToken", where });
          await adapter.deleteMany({ model: "oauthRefreshToken", where });
          await adapter.delete({
            model: "oauthConsent",
            where: [{ field: "id", value: consent.id }],
          });
        });

        return { success: true };
      }
    ),
  },
} satisfies BetterAuthPlugin;
