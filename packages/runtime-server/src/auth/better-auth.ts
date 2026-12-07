import { cimd } from "@better-auth/cimd";
import { mcp, requireMcpAuth } from "@better-auth/mcp";
import { oauthProviderResourceClient } from "@better-auth/oauth-provider/resource-client";
import { PgPool } from "@recount/db";
import {
  EmailAddress,
  HttpUrlString,
  OauthScope,
  UserId,
  WorkspaceId,
} from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { createInsufficientScopeError } from "better-auth/oauth2";
import type { verifyAccessTokenRequest } from "better-auth/oauth2";
import { bearer, emailOTP, jwt } from "better-auth/plugins";
import {
  Cause,
  Context,
  Effect,
  Exit,
  Layer,
  Option,
  Redacted,
  Result,
  Schema,
} from "effect";
import type { HttpClient } from "effect/http";

import { fetchClientMetadataResource } from "./cimd-transport.ts";
import { WorkspaceActorResolver } from "./workspace-actor-resolver.ts";

const HttpOrigin = HttpUrlString.check(
  Schema.makeFilter((value) => URL.parse(value)?.origin === value, {
    message: "Expected an HTTP(S) origin without a path or trailing slash",
  })
);

const BetterAuthOptions = Schema.Struct({
  secret: Schema.Redacted(Schema.NonEmptyString.check(Schema.isMinLength(32))),
  baseUrl: HttpUrlString,
  webAppOrigin: HttpOrigin,
  trustedOrigins: Schema.Array(HttpOrigin),
});

export type BetterAuthOptions = typeof BetterAuthOptions.Encoded;

export const oauthWorkspaceIdClaim = "urn:recount:workspace_id" as const;

export type McpVerifiedClaims = Awaited<
  ReturnType<typeof verifyAccessTokenRequest>
>;

/** An MCP endpoint. Its `oauthScopes` cap every grant that reaches it. */
export interface McpResource {
  readonly path: `/${string}`;
  readonly oauthScopes: ReadonlyArray<OauthScope>;
}

export const mcpResources = {
  mcp: { path: "/mcp", oauthScopes: OauthScope.literals },
  readonlyMcp: { path: "/mcp/readonly", oauthScopes: ["read"] },
} as const satisfies Record<string, McpResource>;

export class McpInsufficientScopeError extends Schema.TaggedError<McpInsufficientScopeError>()(
  "mcp/InsufficientScopeError",
  {
    requiredScopes: Schema.Array(OauthScope),
  }
) {}

export class BetterAuth extends Context.Service<BetterAuth>()(
  "@recount/runtime-server/BetterAuth",
  {
    make: Effect.fnUntraced(function* (options: BetterAuthOptions) {
      const config = yield* Schema.decodeEffect(BetterAuthOptions)(
        options
      ).pipe(Effect.orDie);

      const pgPool = yield* PgPool;
      const mailer = yield* Mailer;
      const workspaceActorResolver = yield* WorkspaceActorResolver;

      const services = yield* Effect.context<
        HttpClient.HttpClient | Mailer | WorkspaceActorResolver
      >();

      const runPromise = Effect.runPromiseWith(services);

      const betterAuthClient = betterAuth({
        appName: "Recount",
        secret: Redacted.value(config.secret),
        baseURL: config.baseUrl,
        database: pgPool,
        trustedOrigins: [...config.trustedOrigins],
        // Session JWTs share the signing key with OAuth access tokens, so disable /token.
        disabledPaths: ["/token"],
        // The HTTP host limits requests. This per-request instance can't keep counts.
        rateLimit: { enabled: false },
        advanced: {
          database: {
            generateId: false,
            // Migrations own the schema. Request-scoped instances must not
            // start a background schema check on a short-lived pool.
            validateSchema: false,
          },
          cookiePrefix: "recount",
        },
        emailAndPassword: {
          enabled: false,
        },
        user: {
          modelName: "users",
          fields: {
            createdAt: "created_at",
            emailVerified: "email_verified",
            image: "image_url",
            name: "full_name",
            updatedAt: "updated_at",
          },
        },
        session: {
          modelName: "sessions",
          fields: {
            createdAt: "created_at",
            expiresAt: "expires_at",
            ipAddress: "ip_address",
            token: "session_token",
            updatedAt: "updated_at",
            userAgent: "user_agent",
            userId: "user_id",
          },
          additionalFields: {
            lastActiveWorkspaceId: {
              type: "string",
              fieldName: "last_active_workspace_id",
              required: false,
              input: false,
            },
          },
        },
        account: {
          modelName: "accounts",
          fields: {
            accessToken: "access_token",
            accessTokenExpiresAt: "access_token_expires_at",
            accountId: "account_id",
            createdAt: "created_at",
            idToken: "id_token",
            providerId: "provider_id",
            refreshToken: "refresh_token",
            refreshTokenExpiresAt: "refresh_token_expires_at",
            updatedAt: "updated_at",
            userId: "user_id",
          },
        },
        verification: {
          modelName: "verifications",
          // Required by @better-auth/mcp's requireMcpAuth() BetterAuthOptions type.
          storeInDatabase: true,
          fields: {
            expiresAt: "expires_at",
            createdAt: "created_at",
            updatedAt: "updated_at",
          },
        },
        plugins: [
          bearer({
            requireSignature: true,
          }),
          emailOTP({
            disableSignUp: false,
            sendVerificationOnSignUp: true,
            // Sending a code again resends the valid one, so an earlier email still works.
            // Reuse needs a recoverable code; encryption keeps it unreadable in the database.
            resendStrategy: "reuse",
            storeOTP: "encrypted",
            sendVerificationOTP: async ({ email: plainEmail, otp, type }) => {
              await runPromise(
                Effect.gen(function* () {
                  const email = yield* EmailAddress.makeEffect(plainEmail);

                  switch (type) {
                    case "sign-in": {
                      return yield* mailer.sendSignInOtp({
                        email,
                        otp,
                      });
                    }

                    case "email-verification": {
                      return yield* mailer.sendEmailVerificationOtp({
                        email,
                        otp,
                      });
                    }

                    case "change-email": {
                      return yield* mailer.sendEmailVerificationOtp({
                        email,
                        otp,
                      });
                    }

                    case "forget-password": {
                      return yield* mailer.sendPasswordResetOtp({
                        email,
                        otp,
                      });
                    }

                    default: {
                      return yield* Effect.die(
                        new Error("Unsupported OTP type")
                      );
                    }
                  }
                })
              );
            },
          }),
          jwt({
            disableSettingJwtHeader: true,
            schema: {
              jwks: {
                fields: {
                  publicKey: "public_key",
                  privateKey: "private_key",
                  createdAt: "created_at",
                  expiresAt: "expires_at",
                  alg: "algorithm",
                  crv: "curve",
                },
              },
            },
          }),
          mcp({
            loginPage: `${config.webAppOrigin}/login`,
            consentPage: `${config.webAppOrigin}/oauth/consent`,
            resource: `${config.baseUrl}${mcpResources.mcp.path}`,
            resources: [`${config.baseUrl}${mcpResources.readonlyMcp.path}`],
            clientRegistrationDefaultResources: [
              `${config.baseUrl}${mcpResources.readonlyMcp.path}`,
            ],
            scopes: [
              "openid",
              "profile",
              "offline_access",
              ...OauthScope.literals,
            ],
            resourceSeedScope: "process",
            schema: {
              oauthClient: {
                modelName: "oauth_clients",
                fields: {
                  clientId: "client_id",
                  clientSecret: "client_secret",
                  clientDiscoveryId: "client_discovery_id",
                  disabled: "is_disabled",
                  skipConsent: "skip_consent",
                  enableEndSession: "enable_end_session",
                  subjectType: "subject_type",
                  clientCredentialsScopes: "client_credentials_scopes",
                  userId: "user_id",
                  createdAt: "created_at",
                  updatedAt: "updated_at",
                  uri: "client_uri",
                  icon: "icon_uri",
                  tos: "tos_uri",
                  policy: "policy_uri",
                  softwareId: "software_id",
                  softwareVersion: "software_version",
                  softwareStatement: "software_statement",
                  redirectUris: "redirect_uris",
                  postLogoutRedirectUris: "post_logout_redirect_uris",
                  backchannelLogoutUri: "backchannel_logout_uri",
                  backchannelLogoutSessionRequired:
                    "backchannel_logout_session_required",
                  tokenEndpointAuthMethod: "token_endpoint_auth_method",
                  applicationType: "application_type",
                  jwksUri: "jwks_uri",
                  grantTypes: "grant_types",
                  responseTypes: "response_types",
                  requirePKCE: "require_pkce",
                  dpopBoundAccessTokens: "dpop_bound_access_tokens",
                  referenceId: "reference_id",
                },
              },
              oauthResource: {
                modelName: "oauth_resources",
                fields: {
                  accessTokenTtl: "access_token_ttl_seconds",
                  refreshTokenTtl: "refresh_token_ttl_seconds",
                  signingAlgorithm: "signing_algorithm",
                  signingKeyId: "signing_key_id",
                  allowedScopes: "allowed_scopes",
                  customClaims: "custom_claims",
                  dpopBoundAccessTokensRequired:
                    "dpop_bound_access_tokens_required",
                  disabled: "is_disabled",
                  createdAt: "created_at",
                  updatedAt: "updated_at",
                  policyVersion: "policy_version",
                },
              },
              oauthClientResource: {
                modelName: "oauth_client_resources",
                fields: {
                  clientId: "client_id",
                  resourceId: "resource_id",
                  createdAt: "created_at",
                },
              },
              oauthRefreshToken: {
                modelName: "oauth_refresh_tokens",
                fields: {
                  clientId: "client_id",
                  sessionId: "session_id",
                  userId: "user_id",
                  referenceId: "reference_id",
                  authorizationCodeId: "authorization_code_id",
                  requestedUserInfoClaims: "requested_user_info_claims",
                  expiresAt: "expires_at",
                  createdAt: "created_at",
                  revoked: "revoked_at",
                  rotatedAt: "rotated_at",
                  rotationReplayResponse: "rotation_replay_response",
                  rotationReplayExpiresAt: "rotation_replay_expires_at",
                  authTime: "authenticated_at",
                },
              },
              oauthAccessToken: {
                modelName: "oauth_access_tokens",
                fields: {
                  clientId: "client_id",
                  sessionId: "session_id",
                  userId: "user_id",
                  referenceId: "reference_id",
                  authorizationCodeId: "authorization_code_id",
                  requestedUserInfoClaims: "requested_user_info_claims",
                  refreshId: "refresh_token_id",
                  expiresAt: "expires_at",
                  createdAt: "created_at",
                  revoked: "revoked_at",
                },
              },
              oauthConsent: {
                modelName: "oauth_consents",
                fields: {
                  clientId: "client_id",
                  userId: "user_id",
                  referenceId: "reference_id",
                  requestedUserInfoClaims: "requested_user_info_claims",
                  createdAt: "created_at",
                  updatedAt: "updated_at",
                },
              },
              oauthClientAssertion: {
                modelName: "oauth_client_assertions",
                fields: {
                  expiresAt: "expires_at",
                },
              },
            },
            postLogin: {
              page: config.webAppOrigin,
              shouldRedirect: () => false,
              consentReferenceId: ({ session }) =>
                Schema.decodeUnknownOption(WorkspaceId)(
                  session.lastActiveWorkspaceId
                ).pipe(Option.getOrUndefined),
            },
            customAccessTokenClaims: async ({ user, referenceId }) => {
              const workspaceIdResult = await runPromise(
                Effect.gen(function* () {
                  const { userId, workspaceId } =
                    yield* Schema.decodeUnknownEffect(
                      Schema.Struct({
                        userId: UserId,
                        workspaceId: WorkspaceId,
                      })
                    )({
                      userId: user?.id,
                      workspaceId: referenceId,
                    }).pipe(Effect.orDie);

                  const workspaceActor = yield* workspaceActorResolver.resolve({
                    userId,
                    workspaceId,
                  });

                  return workspaceActor.workspaceId;
                }).pipe(Effect.result)
              );

              return Result.match(workspaceIdResult, {
                onFailure: () => {
                  throw new APIError("FORBIDDEN", {
                    message: "You are not an active member of this Workspace.",
                  });
                },
                onSuccess: (workspaceId) => ({
                  [oauthWorkspaceIdClaim]: workspaceId,
                }),
              });
            },
          }),
          cimd({
            fetchClientMetadataResource: async (input, init) => {
              const webRequest = new globalThis.Request(input, init);

              return await runPromise(fetchClientMetadataResource(webRequest), {
                signal: webRequest.signal,
              });
            },
            metadataProfile: "mcp-2026-07-28",
            metadataStaleIfError: "6h",
          }),
        ],
      });

      const resourceClient =
        oauthProviderResourceClient(betterAuthClient).getActions();

      return {
        use: Effect.fn("BetterAuth.use")(
          <A>(
            fn: (client: typeof betterAuthClient) => Promise<A>
          ): Effect.Effect<A> =>
            Effect.promise(async () => await fn(betterAuthClient))
        ),
        protectedResourceMetadata: Effect.fn(
          "BetterAuth.protectedResourceMetadata"
        )(function* (mcpResource: McpResource) {
          return yield* Effect.promise(
            async () =>
              await resourceClient.getProtectedResourceMetadata({
                resource: `${config.baseUrl}${mcpResource.path}`,
                bearer_methods_supported: ["header"],
                scopes_supported: [...mcpResource.oauthScopes],
              })
          );
        }),
        protectMcpRequest: Effect.fn("BetterAuth.protectMcpRequest")(function* <
          R,
        >(
          request: globalThis.Request,
          mcpResource: McpResource,
          handler: (
            req: globalThis.Request,
            claims: McpVerifiedClaims
          ) => Effect.Effect<globalThis.Response, McpInsufficientScopeError, R>,
          challengeScopes: ReadonlyArray<OauthScope>
        ): Effect.fn.Return<globalThis.Response, never, R> {
          const handlerServices = yield* Effect.context<R>();
          const runHandlerExit = Effect.runPromiseExitWith(handlerServices);

          const protectedHandler = requireMcpAuth(
            betterAuthClient,
            async (req, claims) => {
              const exit = await runHandlerExit(handler(req, claims));

              return Exit.match(exit, {
                onSuccess: (response) => response,
                onFailure: (cause) =>
                  Option.match(Cause.findErrorOption(cause), {
                    onSome: (scopeError) => {
                      throw createInsufficientScopeError(
                        scopeError.requiredScopes
                      );
                    },
                    onNone: () => {
                      throw Cause.squash(cause);
                    },
                  }),
              });
            },
            {
              resource: `${config.baseUrl}${mcpResource.path}`,
              challengeScopes: [...challengeScopes],
            }
          );

          return yield* Effect.promise(
            async () => await protectedHandler(request)
          );
        }),
      };
    }),
  }
) {
  static readonly layer = (options: BetterAuthOptions) =>
    Layer.effect(BetterAuth, BetterAuth.make(options));
}
