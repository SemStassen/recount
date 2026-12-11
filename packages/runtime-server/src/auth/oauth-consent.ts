import { extendOAuthProvider } from "@better-auth/oauth-provider";
import type { OAuthConsent } from "@better-auth/oauth-provider";
import type { WorkspaceId } from "@recount/kernel";
import type { BetterAuthPlugin } from "better-auth";
import {
  APIError,
  createAuthEndpoint,
  sessionMiddleware,
} from "better-auth/api";
import { Schema } from "effect";

export const oauthWorkspaceIdClaim = "urn:recount:workspace_id" as const;
export const oauthConsentIdClaim = "urn:recount:consent_id" as const;

export const oauthConsentPlugin = (
  resolveWorkspaceId: (member: {
    readonly userId: string;
    readonly workspaceId: string;
  }) => Promise<WorkspaceId>
) =>
  ({
    id: "recount-oauth-consent",
    init: (context) => {
      extendOAuthProvider(context, {
        claims: {
          accessToken: async ({ ctx, user, client, scopes, referenceId }) => {
            if (user == null || referenceId == null) {
              throw new APIError("FORBIDDEN");
            }

            const workspaceId = await resolveWorkspaceId({
              userId: user.id,
              workspaceId: referenceId,
            });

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

            return {
              [oauthWorkspaceIdClaim]: workspaceId,
              [oauthConsentIdClaim]: consent.id,
            };
          },
        },
      });
    },
    endpoints: {
      revokeOauthConsent: createAuthEndpoint(
        "/oauth2/revoke-consent",
        {
          method: "POST",
          body: Schema.toStandardSchemaV1(
            Schema.Struct({ id: Schema.String.check(Schema.isUUID()) })
          ),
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
  }) satisfies BetterAuthPlugin;
