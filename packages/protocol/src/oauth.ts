import { OauthScope, UserId, WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";

export const betterAuthBasePath = "/api/auth";

/** The issuer of the access tokens. Better Auth issues them at its base path. */
export const oauthIssuer = (baseUrl: string) =>
  `${baseUrl}${betterAuthBasePath}`;

export const oauthWorkspaceIdClaim = "urn:recount:workspace_id" as const;

/** RFC 9068 requires the `client_id` claim in a JWT access token: https://datatracker.ietf.org/doc/html/rfc9068#section-2.2 */
export const oauthAccessTokenRequiredClaims = [
  "azp",
  "sub",
  "client_id",
  "exp",
  oauthWorkspaceIdClaim,
];

/** The algorithm of the authorization server's signing key. A verifier accepts no other. */
export const oauthAccessTokenSigningAlgorithm = "EdDSA";

/** The claims of a verified access token that decide who calls and what the grant allows. */
export const OauthAccessTokenClaims = Schema.Struct({
  sub: UserId,
  [oauthWorkspaceIdClaim]: WorkspaceId,
  scope: Schema.optionalKey(Schema.String),
  client_id: Schema.NonEmptyString,
});

/** An MCP endpoint. Its `oauthScopes` cap every grant that reaches it. */
export interface McpResource {
  readonly path: `/${string}`;
  readonly oauthScopes: ReadonlyArray<OauthScope>;
}

export const mcpResources = {
  mcp: { path: "/mcp", oauthScopes: OauthScope.literals },
  readonlyMcp: { path: "/mcp/readonly", oauthScopes: ["read"] },
} as const satisfies Record<string, McpResource>;

/** The canonical server URI of an MCP endpoint, which is also the audience of its access tokens: https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization#canonical-server-uri */
export const mcpResourceUrl = (mcpOrigin: string, mcpResource: McpResource) =>
  `${mcpOrigin}${mcpResource.path}`;
