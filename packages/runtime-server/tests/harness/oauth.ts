import { Database, sessionsTable } from "@recount/db";
import { generateUuid } from "@recount/kernel";
import type { EmailAddress, UserId, WorkspaceId } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Clock, Effect, Layer, Ref, Schema } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { BetterAuth } from "#auth";

const ConsentResponse = Schema.Struct({
  redirect: Schema.Literal(true),
  url: Schema.NonEmptyString,
});

const TokenResponse = Schema.Struct({
  access_token: Schema.NonEmptyString,
  refresh_token: Schema.optionalKey(Schema.NonEmptyString),
  token_type: Schema.optionalKey(Schema.String),
});

interface DpopHeader {
  readonly typ: "dpop+jwt";
  readonly alg: "ES256";
  readonly jwk: {
    readonly kty: string | undefined;
    readonly crv: string | undefined;
    readonly x: string | undefined;
    readonly y: string | undefined;
  };
}

interface DpopClaims {
  readonly jti: string;
  readonly htm: string;
  readonly htu: string;
  readonly iat: number;
  readonly ath?: string;
}

export interface DpopClient {
  readonly signProof: (options: {
    readonly method: string;
    readonly url: string;
    readonly accessToken?: string;
  }) => Effect.Effect<string>;
}

const encodeBase64UrlJson = (value: DpopHeader | DpopClaims) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

export const decodeJsonResponse = <A>(
  response: Response,
  schema: Schema.Codec<A, unknown>
) =>
  Effect.promise(async () => await response.text()).pipe(
    Effect.flatMap(Schema.decodeEffect(Schema.fromJsonString(schema)))
  );

export const sha256Base64Url = (input: string) =>
  Effect.promise(async () => {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(input)
    );

    return Buffer.from(digest).toString("base64url");
  });

export const makeDpopClient: Effect.Effect<DpopClient> = Effect.promise(
  async () => {
    const keyPair = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"]
    );

    const exported = await crypto.subtle.exportKey("jwk", keyPair.publicKey);

    const jwk = {
      kty: exported.kty,
      crv: exported.crv,
      x: exported.x,
      y: exported.y,
    };

    const signProof: DpopClient["signProof"] = Effect.fnUntraced(
      function* (options) {
        const header = encodeBase64UrlJson({
          typ: "dpop+jwt",
          alg: "ES256",
          jwk,
        });

        const iat = Math.floor((yield* Clock.currentTimeMillis) / 1000);

        const claims: DpopClaims =
          options.accessToken === undefined
            ? {
                jti: generateUuid(),
                htm: options.method,
                htu: options.url,
                iat,
              }
            : {
                jti: generateUuid(),
                htm: options.method,
                htu: options.url,
                iat,
                ath: yield* sha256Base64Url(options.accessToken),
              };

        const payload = encodeBase64UrlJson(claims);
        const signingInput = `${header}.${payload}`;

        const signature = yield* Effect.promise(
          async () =>
            await crypto.subtle.sign(
              { name: "ECDSA", hash: "SHA-256" },
              keyPair.privateKey,
              new TextEncoder().encode(signingInput)
            )
        );

        return `${signingInput}.${Buffer.from(signature).toString("base64url")}`;
      }
    );

    return { signProof } satisfies DpopClient;
  }
);

export const makeCimdHttpClientLayer = (options: {
  readonly clientId: string;
  readonly clientName: string;
  readonly redirectUri: string;
}) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) => {
      if (request.url === options.clientId) {
        const body = JSON.stringify({
          client_id: options.clientId,
          client_name: options.clientName,
          redirect_uris: [options.redirectUri],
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

      return Effect.die(new Error(`Unexpected outbound URL: ${request.url}`));
    })
  );

export const mintOauthTokens = Effect.fnUntraced(function* (options: {
  readonly baseUrl: string;
  readonly webAppOrigin: string;
  readonly clientId: string;
  readonly redirectUri: string;
  readonly workspaceId: WorkspaceId;
  readonly userId: UserId;
  readonly email: EmailAddress;
  readonly otpRef: Ref.Ref<string>;
  readonly scope: string;
  readonly dpop?: DpopClient | undefined;
}) {
  const database = yield* Database;
  const betterAuth = yield* BetterAuth;

  const handleAuth = (request: Request) =>
    betterAuth.use(async (client) => await client.handler(request));

  const sendOtpRes = yield* handleAuth(
    new Request(`${options.baseUrl}/api/auth/email-otp/send-verification-otp`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: options.webAppOrigin,
      },
      body: JSON.stringify({ email: options.email, type: "sign-in" }),
    })
  );

  if (sendOtpRes.status !== 200) {
    return yield* Effect.die(
      new Error(
        `Expected 200 from send-verification-otp, got ${sendOtpRes.status}`
      )
    );
  }

  const otp = yield* Ref.get(options.otpRef);

  const signInRes = yield* handleAuth(
    new Request(`${options.baseUrl}/api/auth/sign-in/email-otp`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: options.webAppOrigin,
      },
      body: JSON.stringify({ email: options.email, otp }),
    })
  );

  if (signInRes.status !== 200) {
    return yield* Effect.die(
      new Error(`Expected 200 from sign-in/email-otp, got ${signInRes.status}`)
    );
  }

  const cookieHeader = signInRes.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0] ?? "")
    .join("; ");

  yield* database.drizzle
    .update(sessionsTable)
    .set({ lastActiveWorkspaceId: options.workspaceId })
    .where(eq(sessionsTable.userId, options.userId))
    .execute();

  const codeVerifier =
    "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk-extra-entropy-12345";

  const codeChallenge = yield* sha256Base64Url(codeVerifier);

  const authUrl = new URL(`${options.baseUrl}/api/auth/oauth2/authorize`);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("client_id", options.clientId);
  authUrl.searchParams.set("redirect_uri", options.redirectUri);
  authUrl.searchParams.set("scope", options.scope);
  authUrl.searchParams.set("state", "mcp-test-state");
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("resource", `${options.baseUrl}/mcp`);

  const authorizeRes = yield* handleAuth(
    new Request(authUrl.toString(), {
      method: "GET",
      headers: { cookie: cookieHeader },
    })
  );

  const authorizeLocation = authorizeRes.headers.get("location") ?? "";
  let code = new URL(authorizeLocation).searchParams.get("code");

  if (code === null) {
    const oauthQuery = new URL(authorizeLocation).search.slice(1);

    const consentRes = yield* handleAuth(
      new Request(`${options.baseUrl}/api/auth/oauth2/consent`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: cookieHeader,
          origin: options.webAppOrigin,
        },
        body: JSON.stringify({
          accept: true,
          scope: options.scope,
          oauth_query: oauthQuery,
        }),
      })
    );

    const consentBody = yield* decodeJsonResponse(consentRes, ConsentResponse);
    code = new URL(consentBody.url).searchParams.get("code");
  }

  if (code === null) {
    return yield* Effect.die(
      new Error("Expected authorization code from OAuth flow")
    );
  }

  const tokenParams = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: options.redirectUri,
    client_id: options.clientId,
    code_verifier: codeVerifier,
    resource: `${options.baseUrl}/mcp`,
  });

  const tokenUrl = `${options.baseUrl}/api/auth/oauth2/token`;

  const tokenHeaders = new Headers({
    "content-type": "application/x-www-form-urlencoded",
  });

  if (options.dpop !== undefined) {
    const proof = yield* options.dpop.signProof({
      method: "POST",
      url: tokenUrl,
    });

    tokenHeaders.set("dpop", proof);
  }

  const tokenRes = yield* handleAuth(
    new Request(tokenUrl, {
      method: "POST",
      headers: tokenHeaders,
      body: tokenParams.toString(),
    })
  );

  return yield* decodeJsonResponse(tokenRes, TokenResponse);
});
