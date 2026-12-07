export {
  BetterAuth,
  betterAuthBasePath,
  mcpResources,
  oauthWorkspaceIdClaim,
} from "./better-auth.ts";

export type { BetterAuthOptions, McpResource } from "./better-auth.ts";

export {
  McpInsufficientScopeError,
  McpResourceServer,
} from "./mcp-resource-server.ts";

export type {
  McpResourceServerOptions,
  McpVerifiedClaims,
} from "./mcp-resource-server.ts";

export { WorkspaceMemberResolver } from "./workspace-member-resolver.ts";
