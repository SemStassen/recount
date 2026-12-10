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
});
