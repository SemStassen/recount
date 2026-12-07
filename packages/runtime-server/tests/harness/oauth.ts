import { Database, sessionsTable } from "@recount/db";
import { Mailer } from "@recount/notifications-shared";
import { eq } from "drizzle-orm";
import { Effect, Layer, Redacted, Ref, Schema } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { BetterAuth, WorkspaceMemberResolver } from "#auth";

import type { SeededWorkspaceMember } from "../../seed/workspace-member.ts";
import { unexpectedMailer } from "./runtime.ts";

const webAppOrigin = "https://app.recount.test";

export const mcpClientId = "https://client.example/oauth-client.json";

const redirectUri = "https://client.example/callback";

const RedirectBody = Schema.Struct({ url: Schema.NonEmptyString });

const AccessTokenBody = Schema.Struct({ access_token: Schema.NonEmptyString });

export const readJson = <A>(
  response: globalThis.Response,
  schema: Schema.Codec<A, unknown>
) =>
  Effect.promise(async () => await response.text()).pipe(
    Effect.flatMap(Schema.decodeEffect(Schema.fromJsonString(schema)))
  );

/**
 * A real Better Auth on the test database as the authorization server of `baseUrl`. It signs in
 * Workspace Members with an email code and mints access tokens for the MCP resources on
 * `mcpOrigin` through authorization code with PKCE.
 */
export const makeOauthAuthorizationServer = Effect.fnUntraced(function* ({
  baseUrl,
  mcpOrigin,
}: {
  readonly baseUrl: string;
  readonly mcpOrigin: string;
}) {
  const database = yield* Database;
  const otpRef = yield* Ref.make("");

  const testMailer = Mailer.of({
    ...unexpectedMailer,
    sendSignInOtp: ({ otp }) => Ref.set(otpRef, otp),
  });

  const cimdHttpClient = HttpClient.make((request) =>
    Effect.succeed(
      HttpClientResponse.fromWeb(
        request,
        Response.json({
          client_id: mcpClientId,
          client_name: "Example MCP Client",
          redirect_uris: [redirectUri],
          grant_types: ["authorization_code", "refresh_token"],
          response_types: ["code"],
          token_endpoint_auth_method: "none",
        })
      )
    )
  );

  const betterAuth = yield* BetterAuth.pipe(
    Effect.provide(
      BetterAuth.layer({
        secret: Redacted.make("0123456789abcdef0123456789abcdef"),
        baseUrl,
        webAppOrigin,
        trustedOrigins: [webAppOrigin],
        mcpOrigin,
      }).pipe(
        Layer.provide(Layer.succeed(Mailer, testMailer)),
        Layer.provide(Layer.succeed(HttpClient.HttpClient, cimdHttpClient)),
        Layer.provide(WorkspaceMemberResolver.layer)
      )
    )
  );

  const handle = (request: Request) =>
    betterAuth.use(async (client) => await client.handler(request));

  const signIn = Effect.fnUntraced(function* (
    workspaceMember: SeededWorkspaceMember
  ) {
    yield* handle(
      new Request(`${baseUrl}/api/auth/email-otp/send-verification-otp`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: webAppOrigin },
        body: JSON.stringify({
          email: workspaceMember.user.email,
          type: "sign-in",
        }),
      })
    );

    const signInResponse = yield* handle(
      new Request(`${baseUrl}/api/auth/sign-in/email-otp`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: webAppOrigin },
        body: JSON.stringify({
          email: workspaceMember.user.email,
          otp: yield* Ref.get(otpRef),
        }),
      })
    );

    yield* database.drizzle
      .update(sessionsTable)
      .set({ lastActiveWorkspaceId: workspaceMember.actor.workspaceId })
      .where(eq(sessionsTable.userId, workspaceMember.user.id))
      .execute();

    return {
      cookie: signInResponse.headers
        .getSetCookie()
        .map((part) => part.split(";")[0])
        .join("; "),
      sessionToken: signInResponse.headers.get("set-auth-token") ?? "",
    };
  });

  /** Runs authorization code with PKCE. A consent the user already gave skips the consent step. */
  const mintAccessToken = Effect.fnUntraced(function* ({
    cookie,
    scope,
    resource,
  }: {
    readonly cookie: string;
    readonly scope: string;
    readonly resource: string;
  }) {
    const codeVerifier = "0123456789abcdef0123456789abcdef0123456789abc";

    const digest = yield* Effect.promise(
      async () =>
        await globalThis.crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(codeVerifier)
        )
    );

    const authUrl = new URL(`${baseUrl}/api/auth/oauth2/authorize`);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("client_id", mcpClientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("scope", scope);
    authUrl.searchParams.set("resource", resource);
    authUrl.searchParams.set(
      "code_challenge",
      Buffer.from(digest).toString("base64url")
    );
    authUrl.searchParams.set("code_challenge_method", "S256");

    const authorizeResponse = yield* handle(
      new Request(authUrl, { headers: { cookie } })
    );

    const location = new URL(authorizeResponse.headers.get("location") ?? "");

    const codeUrl =
      location.origin === webAppOrigin
        ? new URL(
            (yield* readJson(
              yield* handle(
                new Request(`${baseUrl}/api/auth/oauth2/consent`, {
                  method: "POST",
                  headers: {
                    "content-type": "application/json",
                    cookie,
                    origin: webAppOrigin,
                  },
                  body: JSON.stringify({
                    accept: true,
                    scope,
                    oauth_query: location.search.slice(1),
                  }),
                })
              ),
              RedirectBody
            )).url
          )
        : location;

    const tokenResponse = yield* handle(
      new Request(`${baseUrl}/api/auth/oauth2/token`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: codeUrl.searchParams.get("code") ?? "",
          redirect_uri: redirectUri,
          client_id: mcpClientId,
          code_verifier: codeVerifier,
          resource,
        }),
      })
    );

    return (yield* readJson(tokenResponse, AccessTokenBody)).access_token;
  });

  /** Signs claims with the authorization server's key, to send a token that it never mints. */
  const signJwt = (payload: Schema.JsonObject) =>
    betterAuth.use(async (client) => {
      const signed = await client.api.signJWT({ body: { payload } });

      return signed.token;
    });

  return { betterAuth, handle, signIn, mintAccessToken, signJwt };
});
