import { describe, expect, it } from "@effect/vitest";
import {
  Database,
  oauthConsentsTable,
  oauthRefreshTokensTable,
} from "@recount/db";
import { generateUuid } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { Jwt } from "effect/jose";

import { oauthConsentIdClaim } from "#auth";

import { makeMcpTestHarness } from "../harness/mcp.ts";
import { sha256Base64Url } from "../harness/oauth.ts";
import { pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const ConsentClaims = Schema.Struct({ [oauthConsentIdClaim]: Schema.String });

const consentIdFromToken = Effect.fnUntraced(function* (token: string) {
  const { claims } = yield* Jwt.decodeUnverified(token);

  const consentClaims =
    yield* Schema.decodeUnknownEffect(ConsentClaims)(claims);

  return consentClaims[oauthConsentIdClaim];
});

describe("MCP connection revocation", () => {
  it.effect(
    "revokes access and refresh tokens without restoring old access after reconnecting",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const owner = yield* makeMcpTestHarness();
        const tokens = yield* owner.mintTokens("openid offline_access read");
        const consentId = yield* consentIdFromToken(tokens.access_token);
        const other = yield* makeMcpTestHarness();

        const otherTokens = yield* other.mintTokens(
          "openid offline_access read"
        );

        const listTools = { method: "tools/list" as const, params: {} };

        const revoke = (cookie = "") =>
          owner.handleAuth(
            new Request(`${owner.baseUrl}/api/auth/oauth2/revoke-consent`, {
              method: "POST",
              headers: {
                "content-type": "application/json",
                origin: "https://app.recount.test",
                cookie,
              },
              body: JSON.stringify({ id: consentId }),
            })
          );

        expect((yield* revoke()).status).toBe(401);
        expect((yield* revoke(otherTokens.cookieHeader)).status).toBe(200);
        expect(
          (yield* owner.postMcp(listTools, tokens.access_token)).status
        ).toBe(200);

        const [consent] = yield* database.drizzle
          .select()
          .from(oauthConsentsTable)
          .where(eq(oauthConsentsTable.id, consentId))
          .execute();

        const anotherWorkspaceId = generateUuid();
        const anotherConsentId = generateUuid();

        const originalConsent = Option.getOrThrow(
          Option.fromNullishOr(consent)
        );

        yield* database.drizzle
          .insert(oauthConsentsTable)
          .values({
            ...originalConsent,
            id: anotherConsentId,
            referenceId: anotherWorkspaceId,
          })
          .execute();

        const [refreshToken] = yield* database.drizzle
          .select()
          .from(oauthRefreshTokensTable)
          .where(
            eq(oauthRefreshTokensTable.userId, owner.workspaceMember.user.id)
          )
          .execute();

        const anotherRefreshTokenId = generateUuid();
        yield* database.drizzle
          .insert(oauthRefreshTokensTable)
          .values({
            ...Option.getOrThrow(Option.fromNullishOr(refreshToken)),
            id: anotherRefreshTokenId,
            token: "other-workspace-refresh-token",
            referenceId: anotherWorkspaceId,
          })
          .execute();

        expect((yield* revoke(tokens.cookieHeader)).status).toBe(200);

        const revokedResponse = yield* owner.postMcp(
          listTools,
          tokens.access_token
        );

        expect(revokedResponse.status).toBe(401);
        expect(revokedResponse.headers.get("www-authenticate")).toContain(
          "invalid_token"
        );
        expect(
          (yield* other.postMcp(listTools, otherTokens.access_token)).status
        ).toBe(200);

        expect(
          yield* database.drizzle
            .select()
            .from(oauthConsentsTable)
            .where(eq(oauthConsentsTable.id, anotherConsentId))
            .execute()
        ).toHaveLength(1);
        expect(
          yield* database.drizzle
            .select()
            .from(oauthRefreshTokensTable)
            .where(eq(oauthRefreshTokensTable.id, anotherRefreshTokenId))
            .execute()
        ).toHaveLength(1);

        const refresh = yield* owner.handleAuth(
          new Request(`${owner.baseUrl}/api/auth/oauth2/token`, {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              grant_type: "refresh_token",
              refresh_token: Option.getOrThrow(
                Option.fromNullishOr(tokens.refresh_token)
              ),
              client_id: "https://client.example/oauth-client.json",
              resource: `${owner.baseUrl}/mcp`,
            }).toString(),
          })
        );

        expect(refresh.status).toBe(400);
        expect((yield* revoke(tokens.cookieHeader)).status).toBe(200);

        const reconnected = yield* owner.mintTokens(
          "openid offline_access read"
        );

        expect(yield* consentIdFromToken(reconnected.access_token)).not.toBe(
          consentId
        );
        expect(
          (yield* owner.postMcp(listTools, reconnected.access_token)).status
        ).toBe(200);
        expect(
          (yield* owner.postMcp(listTools, tokens.access_token)).status
        ).toBe(401);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "rejects a code issued before revocation when the new approval has fewer scopes",
    () =>
      Effect.gen(function* () {
        const owner = yield* makeMcpTestHarness();

        const tokens = yield* owner.mintTokens(
          "openid offline_access read write"
        );

        const consentId = yield* consentIdFromToken(tokens.access_token);
        const codeVerifier = generateUuid();
        const clientId = "https://client.example/oauth-client.json";
        const redirectUri = "https://client.example/callback";

        const authorizeUrl = new URL(
          `${owner.baseUrl}/api/auth/oauth2/authorize`
        );

        authorizeUrl.search = new URLSearchParams({
          response_type: "code",
          client_id: clientId,
          redirect_uri: redirectUri,
          scope: "openid offline_access read write",
          state: "pending-code",
          code_challenge: yield* sha256Base64Url(codeVerifier),
          code_challenge_method: "S256",
          resource: `${owner.baseUrl}/mcp`,
        }).toString();

        const authorized = yield* owner.handleAuth(
          new Request(authorizeUrl, {
            headers: { cookie: tokens.cookieHeader },
          })
        );

        const code = new URL(
          authorized.headers.get("location") ?? ""
        ).searchParams.get("code");

        expect(code).not.toBeNull();

        const revoked = yield* owner.handleAuth(
          new Request(`${owner.baseUrl}/api/auth/oauth2/revoke-consent`, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              origin: "https://app.recount.test",
              cookie: tokens.cookieHeader,
            },
            body: JSON.stringify({ id: consentId }),
          })
        );

        expect(revoked.status).toBe(200);

        yield* owner.mintTokens("openid offline_access read");

        const exchanged = yield* owner.handleAuth(
          new Request(`${owner.baseUrl}/api/auth/oauth2/token`, {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              grant_type: "authorization_code",
              code: code ?? "",
              redirect_uri: redirectUri,
              client_id: clientId,
              code_verifier: codeVerifier,
              resource: `${owner.baseUrl}/mcp`,
            }).toString(),
          })
        );

        expect(exchanged.status).toBe(403);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "refuses authorization without a resource and removes the built-in consent endpoints",
    () =>
      Effect.gen(function* () {
        const owner = yield* makeMcpTestHarness();
        const tokens = yield* owner.mintTokens("openid read");

        const authorizeUrl = new URL(
          `${owner.baseUrl}/api/auth/oauth2/authorize`
        );

        authorizeUrl.search = new URLSearchParams({
          response_type: "code",
          client_id: "https://client.example/oauth-client.json",
          redirect_uri: "https://client.example/callback",
          scope: "openid read",
          state: "no-resource",
          code_challenge: yield* sha256Base64Url(generateUuid()),
          code_challenge_method: "S256",
        }).toString();

        const authorized = yield* owner.handleAuth(
          new Request(authorizeUrl, {
            headers: { cookie: tokens.cookieHeader },
          })
        );

        expect(authorized.status).toBe(400);

        for (const path of ["delete-consent", "update-consent"]) {
          const response = yield* owner.handleAuth(
            new Request(`${owner.baseUrl}/api/auth/oauth2/${path}`, {
              method: "POST",
              headers: {
                "content-type": "application/json",
                origin: "https://app.recount.test",
                cookie: tokens.cookieHeader,
              },
              body: JSON.stringify({
                id: generateUuid(),
                update: { scopes: [] },
              }),
            })
          );

          expect(response.status).toBe(404);
        }
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
