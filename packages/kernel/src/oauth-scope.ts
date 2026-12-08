import { Option, Schema, String } from "effect";

import type { WorkspacePermission } from "./permission.ts";

export const OauthScope = Schema.Literals(["read", "write"]);

export type OauthScope = typeof OauthScope.Type;

const scopePermissions: Record<
  OauthScope,
  ReadonlyArray<WorkspacePermission>
> = {
  read: [
    "activity:read",
    "billing:read",
    "budget:read",
    "client:read",
    "project:read",
    "spend:read",
    "time-entry:read-own",
    "workspace-member:read",
  ],
  write: [
    "activity:write",
    "billing:write",
    "budget:write",
    "client:write",
    "project:write",
    "spend:write",
    "time-entry:write-own",
  ],
};

/** MCP servers account for scope hierarchies where a broader scope implies narrower ones: https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization#step-up-authorization-flow */
const expandedScopes: Record<OauthScope, ReadonlyArray<OauthScope>> = {
  read: ["read"],
  write: ["write", "read"],
};

const permissionsForScope = (
  scope: OauthScope
): ReadonlyArray<WorkspacePermission> =>
  expandedScopes[scope].flatMap((included) => scopePermissions[included]);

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
  new Set(parseOauthScopes(rawScopes).flatMap(permissionsForScope));

export const oauthScopesSatisfy = (
  grantedScopes: Iterable<string>,
  requiredScope: OauthScope
): boolean => {
  for (const scope of grantedScopes) {
    if (
      Schema.is(OauthScope)(scope) &&
      expandedScopes[scope].includes(requiredScope)
    ) {
      return true;
    }
  }

  return false;
};

export const requiredOauthScope = (
  permissions: ReadonlyArray<WorkspacePermission>
): Option.Option<OauthScope> => {
  for (const scope of OauthScope.literals) {
    const allowed = new Set(permissionsForScope(scope));

    if (permissions.every((permission) => allowed.has(permission))) {
      return Option.some(scope);
    }
  }

  return Option.none();
};
