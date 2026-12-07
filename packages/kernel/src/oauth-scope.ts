import { Array, Order, Schema, String } from "effect";

import type { WorkspacePermission } from "./permission.ts";

export const OauthScope = Schema.Literals(["read", "write"]);

export type OauthScope = typeof OauthScope.Type;

interface OauthScopeGrant {
  readonly implies: ReadonlyArray<OauthScope>;
  readonly permissions: ReadonlyArray<WorkspacePermission>;
}

/** MCP servers account for scope hierarchies where a broader scope implies narrower ones: https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization#step-up-authorization-flow */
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
    permissions: [
      "activity:write",
      "billing:write",
      "budget:write",
      "client:write",
      "project:write",
      "spend:write",
      "time-entry:write-own",
    ],
  },
};

const expandOauthScope = (scope: OauthScope): ReadonlyArray<OauthScope> => [
  scope,
  ...oauthScopeGrants[scope].implies.flatMap(expandOauthScope),
];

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

export const resolveOauthPermissions = (
  rawScopes: string
): ReadonlySet<WorkspacePermission> =>
  new Set(parseOauthScopes(rawScopes).flatMap(permissionsOfOauthScope));

export const oauthScopesSatisfy = (
  grantedScopes: ReadonlyArray<OauthScope>,
  requiredScope: OauthScope
): boolean =>
  grantedScopes.some((scope) =>
    expandOauthScope(scope).includes(requiredScope)
  );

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
