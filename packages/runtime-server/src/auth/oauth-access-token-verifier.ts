import {
  capOauthScopes,
  HttpUrlString,
  parseOauthScopes,
} from "@recount/kernel";
import type { OauthScope, UserId, WorkspaceId } from "@recount/kernel";
import {
  mcpResources,
  mcpResourceUrl,
  OauthAccessTokenClaims,
  oauthAccessTokenRequiredClaims,
  oauthAccessTokenSigningAlgorithm,
  oauthIssuer,
  oauthWorkspaceIdClaim,
} from "@recount/protocol/oauth";
import {
  parseAccessTokenAuthorization,
  verifyJwsAccessToken,
} from "better-auth/oauth2";
import { Context, Effect, Layer, Option, Predicate, Schema } from "effect";
import { decodeJwt, decodeProtectedHeader, errors } from "jose";

import { BetterAuth, HttpOrigin } from "./better-auth.ts";

const OauthAccessTokenVerifierOptions = Schema.Struct({
  baseUrl: HttpUrlString,
  mcpOrigin: HttpOrigin,
});

type OauthAccessTokenVerifierOptions =
  typeof OauthAccessTokenVerifierOptions.Encoded;

interface VerifiedOauthAccessToken {
  readonly userId: UserId;
  readonly workspaceId: WorkspaceId;
  readonly clientId: string;
  /** The granted scopes, capped by the MCP resource that the token is for. */
  readonly scopes: ReadonlyArray<OauthScope>;
}

interface OauthAccessTokenVerifierShape {
  /** None when the `Authorization` header does not carry a valid access token for an MCP resource. */
  readonly verify: (
    authorization: string | undefined
  ) => Effect.Effect<Option.Option<VerifiedOauthAccessToken>>;
}

const AccessTokenAudience = Schema.Struct({
  aud: Schema.Union([Schema.String, Schema.Array(Schema.String)]),
});

// A host builds the server for each invocation, so the key cache must outlive
// that instance. One issuer has one key store, so the issuer keys the cache.
const jwksCacheKeys = new Map<string, object>();

const jwksCacheKeyOf = (issuer: string) => {
  const existing = jwksCacheKeys.get(issuer);

  if (existing !== undefined) {
    return existing;
  }

  const created = {};
  jwksCacheKeys.set(issuer, created);

  return created;
};

// The same split as Better Auth's resource server: these codes are failures of
// the key set, not of the token.
const keySetErrorCodes = new Set<string>([
  errors.JWKSTimeout.code,
  errors.JWKSInvalid.code,
  errors.JWKSMultipleMatchingKeys.code,
]);

/** Reads a token's header and claims without its signature. None when it is not a JWT, so a malformed token never reaches the key lookup. */
const decodeUnverified = (token: string) => {
  try {
    decodeProtectedHeader(token);

    return Option.some(decodeJwt(token));
  } catch {
    return Option.none();
  }
};

/**
 * Verifies the OAuth access tokens that this server's Better Auth issued, with its keys read in
 * process, so the server trusts no other verifier. When a key read fails, Better Auth keeps
 * verifying with the keys it read up to 10 minutes before.
 */
export class OauthAccessTokenVerifier extends Context.Service<
  OauthAccessTokenVerifier,
  OauthAccessTokenVerifierShape
>()("@recount/runtime-server/OauthAccessTokenVerifier") {
  static readonly layer = (options: OauthAccessTokenVerifierOptions) =>
    Layer.effect(
      OauthAccessTokenVerifier,
      Effect.gen(function* () {
        const config = yield* Schema.decodeEffect(
          OauthAccessTokenVerifierOptions
        )(options).pipe(Effect.orDie);

        const betterAuth = yield* BetterAuth;
        const issuer = oauthIssuer(config.baseUrl);

        const audiences = Object.values(mcpResources).map((mcpResource) => ({
          url: mcpResourceUrl(config.mcpOrigin, mcpResource),
          mcpResource,
        }));

        const runPromise = Effect.runPromiseWith(yield* Effect.context());

        const jwksFetch = async () =>
          await runPromise(
            betterAuth.use(async (client) => await client.api.getJwks())
          );

        const verifyJws = (token: string) =>
          Effect.promise(async () => {
            try {
              return Option.some(
                await verifyJwsAccessToken(token, {
                  jwksFetch,
                  jwksCacheKey: jwksCacheKeyOf(issuer),
                  verifyOptions: {
                    algorithms: [oauthAccessTokenSigningAlgorithm],
                    issuer,
                    audience: audiences.map(({ url }) => url),
                    requiredClaims: oauthAccessTokenRequiredClaims,
                  },
                })
              );
            } catch (error) {
              if (
                error instanceof errors.JOSEError &&
                !keySetErrorCodes.has(error.code)
              ) {
                return Option.none();
              }

              throw error;
            }
          });

        return OauthAccessTokenVerifier.of({
          verify: Effect.fn("OauthAccessTokenVerifier.verify")(
            function* (authorization) {
              const parsed = parseAccessTokenAuthorization(authorization);

              // This server cannot check a DPoP proof, so it refuses the DPoP scheme and every sender-bound (`cnf`) token.
              if (parsed?.scheme !== "Bearer") {
                return Option.none();
              }

              const maybeUnverifiedPayload = decodeUnverified(parsed.token);

              if (
                Option.isNone(maybeUnverifiedPayload) ||
                Predicate.hasProperty(maybeUnverifiedPayload.value, "cnf")
              ) {
                return Option.none();
              }

              const maybePayload = yield* verifyJws(parsed.token);

              if (Option.isNone(maybePayload)) {
                return Option.none();
              }

              const payload = maybePayload.value;

              const maybeClaims = Schema.decodeUnknownOption(
                Schema.Struct({
                  ...OauthAccessTokenClaims.fields,
                  ...AccessTokenAudience.fields,
                })
              )(payload);

              if (Option.isNone(maybeClaims)) {
                return Option.none();
              }

              const claims = maybeClaims.value;
              const tokenAudiences = new Set([claims.aud].flat());

              const matchingAudiences = audiences.filter(({ url }) =>
                tokenAudiences.has(url)
              );

              const [audience] = matchingAudiences;

              if (audience === undefined || matchingAudiences.length > 1) {
                return Option.none();
              }

              return Option.some({
                userId: claims.sub,
                workspaceId: claims[oauthWorkspaceIdClaim],
                clientId: claims.client_id,
                scopes: capOauthScopes(
                  parseOauthScopes(claims.scope ?? ""),
                  audience.mcpResource.oauthScopes
                ),
              });
            }
          ),
        });
      })
    );
}
