import { OauthScope } from "@recount/kernel";

export const betterAuthBasePath = "/api/auth";

/** The issuer of the access tokens. Better Auth issues them at its base path. */
export const oauthIssuer = (baseUrl: string) =>
  `${baseUrl}${betterAuthBasePath}`;

export const oauthWorkspaceIdClaim = "urn:recount:workspace_id" as const;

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
