import { Option, Schema, String } from "effect";

import type { WorkspacePermission } from "./permission.ts";

export const OauthScope = Schema.Literals(["read", "write"]);

export type OauthScope = typeof OauthScope.Type;

const readPermissions: ReadonlyArray<WorkspacePermission> = [
  "activity:read",
  "billing:read",
  "budget:read",
  "client:read",
  "project:read",
  "spend:read",
  "time-entry:read-own",
  "workspace-member:read",
];

const writePermissions: ReadonlyArray<WorkspacePermission> = [
  ...readPermissions,
  "activity:write",
  "billing:write",
  "budget:write",
  "client:write",
  "project:write",
  "spend:write",
  "time-entry:write-own",
];

const oauthScopePermissions: Record<
  OauthScope,
  ReadonlyArray<WorkspacePermission>
> = {
  read: readPermissions,
  write: writePermissions,
};

export const parseOauthScopes = (
  rawScopes: string
): ReadonlyArray<OauthScope> =>
  rawScopes
    .split(/\s+/u)
    .filter(String.isNonEmpty)
    .filter(Schema.is(OauthScope));

export const resolveOauthPermissions = (
  rawScopes: string
): ReadonlySet<WorkspacePermission> =>
  new Set(
    parseOauthScopes(rawScopes).flatMap((scope) => oauthScopePermissions[scope])
  );

/** MCP servers account for scope hierarchies where a broader scope implies narrower ones: https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization#step-up-authorization-flow */
export const oauthScopesSatisfy = (
  grantedScopes: Iterable<string>,
  requiredScope: OauthScope
): boolean => {
  const granted = new Set(grantedScopes);

  return (
    granted.has(requiredScope) ||
    (requiredScope === "read" && granted.has("write"))
  );
};

export const requiredOauthScope = (
  permissions: ReadonlyArray<WorkspacePermission>
): Option.Option<OauthScope> => {
  if (permissions.every((permission) => readPermissions.includes(permission))) {
    return Option.some("read");
  }

  if (
    permissions.every((permission) => writePermissions.includes(permission))
  ) {
    return Option.some("write");
  }

  return Option.none();
};
