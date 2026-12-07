import { Array, Order, Schema, String } from "effect";

import type { WorkspacePermission } from "./permission.ts";

export const OauthScope = Schema.Literals(["read", "write"]);

export type OauthScope = typeof OauthScope.Type;

interface OauthScopeGrant {
  readonly implies: ReadonlyArray<OauthScope>;
  readonly permissions: ReadonlyArray<WorkspacePermission>;
}

/** MCP servers must account for scope hierarchies, where a broader scope implies narrower ones: https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization#step-up-authorization-flow */
const oauthScopeGrants: Record<OauthScope, OauthScopeGrant> = {
  read: {
    implies: [],
    permissions: [
      "activity:read",
      "billing:read",
      "budget:read",
      "client:read",
      "project:read",
      "spend:read",
      "time-entry:read-own",
      "workspace-member:read",
    ],
  },
  write: {
    implies: ["read"],
    permissions: ["time-entry:write-own"],
  },
};

const permissionsOfOauthScope = (
  scope: OauthScope
): ReadonlyArray<WorkspacePermission> => [
  ...oauthScopeGrants[scope].permissions,
  ...oauthScopeGrants[scope].implies.flatMap(permissionsOfOauthScope),
];

export const parseOauthScopes = (
  rawScopes: string
): ReadonlyArray<OauthScope> =>
  rawScopes
    .split(/\s+/u)
    .filter(String.isNonEmpty)
    .filter(Schema.is(OauthScope));

export const permissionsOfOauthScopes = (
  scopes: ReadonlyArray<OauthScope>
): ReadonlySet<WorkspacePermission> =>
  new Set(scopes.flatMap(permissionsOfOauthScope));

/** Returns the resource scopes that the granted scopes cover. A `write` grant covers `read`. */
export const capOauthScopes = (
  grantedOauthScopes: ReadonlyArray<OauthScope>,
  resourceOauthScopes: ReadonlyArray<OauthScope>
) => {
  const grantedPermissions = permissionsOfOauthScopes(grantedOauthScopes);

  return resourceOauthScopes.filter((scope) =>
    [...permissionsOfOauthScopes([scope])].every((permission) =>
      grantedPermissions.has(permission)
    )
  );
};

export const requiredOauthScope = (
  permissions: ReadonlyArray<WorkspacePermission>
) =>
  Array.head(
    Array.sortWith(
      OauthScope.literals.filter((scope) =>
        permissions.every((permission) =>
          permissionsOfOauthScope(scope).includes(permission)
        )
      ),
      (scope) => permissionsOfOauthScope(scope).length,
      Order.Number
    )
  );
