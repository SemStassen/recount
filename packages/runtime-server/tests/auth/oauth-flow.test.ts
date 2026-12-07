import { describe, expect, it } from "@effect/vitest";
import { Database, sessionsTable, workspaceMembersTable } from "@recount/db";
import { Transaction } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { eq } from "drizzle-orm";
import { Effect, Layer, Redacted, Ref, Schema } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { BetterAuth, WorkspaceMemberResolver } from "#auth";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  pgliteRuntimeTestLayer,
  unexpectedMailer,
} from "../harness/runtime.ts";

const AuthorizationServerMetadata = Schema.Struct({
  client_id_metadata_document_supported: Schema.Boolean,
});

const ConsentResponse = Schema.Struct({
  redirect: Schema.Literal(true),
  url: Schema.NonEmptyString,
});

const TokenResponse = Schema.Struct({
  access_token: Schema.NonEmptyString,
  refresh_token: Schema.NonEmptyString,
});

const AccessTokenClaims = Schema.Struct({
  aud: Schema.Union([Schema.String, Schema.Array(Schema.String)]),
  scope: Schema.String,
  "urn:recount:workspace_id": Schema.String,
});

const decodeJsonResponse = <A>(
  response: globalThis.Response,
  schema: Schema.Codec<A, unknown>
) =>
  Effect.promise(async () => await response.text()).pipe(
    Effect.flatMap(Schema.decodeEffect(Schema.fromJsonString(schema)))
  );

const decodeJwtClaims = (jwt: string) => {
  const [, payload = ""] = jwt.split(".");

  return Schema.decodeEffect(Schema.fromJsonString(AccessTokenClaims))(
    Buffer.from(payload, "base64url").toString("utf-8")
  );
};

const sha256Base64Url = (input: string) =>
  Effect.promise(async () => {
    const digest = await globalThis.crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(input)
    );

    return Buffer.from(digest).toString("base64url");
  });

describe("OAuth 2.1 + CIMD end-to-end flow", () => {
  it.effect(
    "discovers metadata, registers a CIMD client, consents, mints and refreshes workspace-scoped JWTs, and rejects refresh after deactivation",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const transaction = yield* Transaction;
        const workspace = yield* seedWorkspace();

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const otpRef = yield* Ref.make("");

        const testMailer = Mailer.of({
          ...unexpectedMailer,
          sendSignInOtp: ({ otp }) => Ref.set(otpRef, otp),
        });

        const clientId = "https://client.example/oauth-client.json";
        const redirectUri = "https://client.example/callback";
        const baseUrl = "https://api.recount.test";
        const mcpOrigin = "https://mcp.recount.test";
        const webAppOrigin = "https://app.recount.test";
        const secret = "0123456789abcdef0123456789abcdef";

        const cimdHttpClient = HttpClient.make((request) => {
          if (request.url === clientId) {
            const body = JSON.stringify({
              client_id: clientId,
              client_name: "Example MCP Client",
              redirect_uris: [redirectUri],
              grant_types: ["authorization_code", "refresh_token"],
              response_types: ["code"],
              token_endpoint_auth_method: "none",
            });

            return Effect.succeed(
              HttpClientResponse.fromWeb(
                request,
                new Response(body, {
                  status: 200,
                  headers: { "content-type": "application/json" },
                })
              )
            );
          }

          return Effect.die(
            new Error(`Unexpected outbound URL: ${request.url}`)
          );
        });

        const authLayer = BetterAuth.layer({
          secret: Redacted.make(secret),
          baseUrl,
          webAppOrigin,
          trustedOrigins: [webAppOrigin],
          mcpOrigin,
        }).pipe(
          Layer.provide(Layer.succeed(Mailer, testMailer)),
          Layer.provide(Layer.succeed(HttpClient.HttpClient, cimdHttpClient)),
          Layer.provide(WorkspaceMemberResolver.layer)
        );

        yield* Effect.gen(function* () {
          const betterAuth = yield* BetterAuth;

          const handle = (req: Request) =>
            betterAuth.use(async (client) => await client.handler(req));

          // 0. Sign in via real emailOTP flow and set lastActiveWorkspaceId on the session
          const sendOtpRes = yield* handle(
            new Request(`${baseUrl}/api/auth/email-otp/send-verification-otp`, {
              method: "POST",
              headers: {
                "content-type": "application/json",
                origin: webAppOrigin,
              },
              body: JSON.stringify({
                email: member.user.email,
                type: "sign-in",
              }),
            })
          );

          expect(sendOtpRes.status).toBe(200);
          const otp = yield* Ref.get(otpRef);
          expect(otp.length).toBeGreaterThan(0);

          const signInRes = yield* handle(
            new Request(`${baseUrl}/api/auth/sign-in/email-otp`, {
              method: "POST",
              headers: {
                "content-type": "application/json",
                origin: webAppOrigin,
              },
              body: JSON.stringify({
                email: member.user.email,
                otp,
              }),
            })
          );

          expect(signInRes.status).toBe(200);

          const cookieHeader = signInRes.headers
            .getSetCookie()
            .map((cookie) => cookie.split(";")[0] ?? "")
            .join("; ");

          yield* database.drizzle
            .update(sessionsTable)
            .set({ lastActiveWorkspaceId: workspace.id })
            .where(eq(sessionsTable.userId, member.user.id))
            .execute();

          // 1. Authorization server discovery metadata
          const asMetaRes = yield* handle(
            new Request(
              `${baseUrl}/.well-known/oauth-authorization-server/api/auth`
            )
          );

          expect(asMetaRes.status).toBe(200);

          const asMeta = yield* decodeJsonResponse(
            asMetaRes,
            AuthorizationServerMetadata
          );

          expect(asMeta.client_id_metadata_document_supported).toBe(true);

          // 2. Authorize with CIMD client_id + PKCE S256
          const codeVerifier =
            "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk-extra-entropy-12345";

          const codeChallenge = yield* sha256Base64Url(codeVerifier);

          const authUrl = new URL(`${baseUrl}/api/auth/oauth2/authorize`);
          authUrl.searchParams.set("response_type", "code");
          authUrl.searchParams.set("client_id", clientId);
          authUrl.searchParams.set("redirect_uri", redirectUri);
          authUrl.searchParams.set("scope", "openid offline_access read");
          authUrl.searchParams.set("resource", `${mcpOrigin}/mcp`);
          authUrl.searchParams.set("state", "test-state-123");
          authUrl.searchParams.set("code_challenge", codeChallenge);
          authUrl.searchParams.set("code_challenge_method", "S256");

          const authRes = yield* handle(
            new Request(authUrl.toString(), {
              method: "GET",
              headers: { cookie: cookieHeader },
            })
          );

          const consentLocation = authRes.headers.get("location") ?? "";
          expect(authRes.status).toBe(302);
          expect(consentLocation).toContain(`${webAppOrigin}/oauth/consent`);

          const oauthQuery = new URL(consentLocation).search.slice(1);

          // 3. Approve consent (reads session.lastActiveWorkspaceId via postLogin.consentReferenceId)
          const consentRes = yield* handle(
            new Request(`${baseUrl}/api/auth/oauth2/consent`, {
              method: "POST",
              headers: {
                "content-type": "application/json",
                cookie: cookieHeader,
                origin: webAppOrigin,
              },
              body: JSON.stringify({
                accept: true,
                scope: "openid offline_access read",
                oauth_query: oauthQuery,
              }),
            })
          );

          expect(consentRes.status).toBe(200);

          const consentBody = yield* decodeJsonResponse(
            consentRes,
            ConsentResponse
          );

          expect(consentBody.redirect).toBe(true);
          const code = new URL(consentBody.url).searchParams.get("code");
          expect(code).toBeTruthy();

          // 4. Exchange authorization code for JWT access token + refresh token
          const tokenRes = yield* handle(
            new Request(`${baseUrl}/api/auth/oauth2/token`, {
              method: "POST",
              headers: { "content-type": "application/x-www-form-urlencoded" },
              body: new URLSearchParams({
                grant_type: "authorization_code",
                code: code ?? "",
                redirect_uri: redirectUri,
                client_id: clientId,
                code_verifier: codeVerifier,
                resource: `${mcpOrigin}/mcp`,
              }).toString(),
            })
          );

          expect(tokenRes.status).toBe(200);

          const tokenBody = yield* decodeJsonResponse(tokenRes, TokenResponse);

          const initialClaims = yield* decodeJwtClaims(tokenBody.access_token);
          expect(initialClaims["urn:recount:workspace_id"]).toBe(workspace.id);
          expect(initialClaims.scope).toContain("read");
          expect(initialClaims.aud).toStrictEqual([
            `${mcpOrigin}/mcp`,
            `${baseUrl}/api/auth/oauth2/userinfo`,
          ]);

          // 5. The session middleware of the RPC edge gets no session from an OAuth access token
          const sessionFromAccessToken = yield* betterAuth.use(
            async (client) =>
              await client.api.getSession({
                headers: new Headers({
                  authorization: `Bearer ${tokenBody.access_token}`,
                }),
              })
          );

          expect(sessionFromAccessToken).toBeNull();

          const sessionFromSessionToken = yield* betterAuth.use(
            async (client) =>
              await client.api.getSession({
                headers: new Headers({
                  authorization: `Bearer ${signInRes.headers.get("set-auth-token") ?? ""}`,
                }),
              })
          );

          expect(sessionFromSessionToken?.user.id).toBe(member.user.id);

          // 6. Refresh token succeeds for active Workspace Member
          const refreshRes = yield* handle(
            new Request(`${baseUrl}/api/auth/oauth2/token`, {
              method: "POST",
              headers: { "content-type": "application/x-www-form-urlencoded" },
              body: new URLSearchParams({
                grant_type: "refresh_token",
                refresh_token: tokenBody.refresh_token,
                client_id: clientId,
                resource: `${mcpOrigin}/mcp`,
              }).toString(),
            })
          );

          expect(refreshRes.status).toBe(200);

          const refreshedBody = yield* decodeJsonResponse(
            refreshRes,
            TokenResponse
          );

          expect(refreshedBody.refresh_token).not.toBe(tokenBody.refresh_token);

          const refreshedClaims = yield* decodeJwtClaims(
            refreshedBody.access_token
          );

          expect(refreshedClaims["urn:recount:workspace_id"]).toBe(
            workspace.id
          );

          // 7. Deactivate Workspace Member -> refresh must fail with 403
          yield* transaction.withTransaction(workspace.id)(
            database.drizzle
              .update(workspaceMembersTable)
              .set({ status: "inactive", role: null })
              .where(
                eq(workspaceMembersTable.id, member.activeWorkspaceMember.id)
              )
              .execute()
          );

          const revokedRes = yield* handle(
            new Request(`${baseUrl}/api/auth/oauth2/token`, {
              method: "POST",
              headers: { "content-type": "application/x-www-form-urlencoded" },
              body: new URLSearchParams({
                grant_type: "refresh_token",
                refresh_token: refreshedBody.refresh_token,
                client_id: clientId,
                resource: `${mcpOrigin}/mcp`,
              }).toString(),
            })
          );

          expect(revokedRes.status).toBe(403);
        }).pipe(Effect.provide(authLayer));
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
