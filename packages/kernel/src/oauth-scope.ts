import { Array, Schema, String } from "effect";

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

const oauthScopePermissions: Record<
  OauthScope,
  ReadonlyArray<WorkspacePermission>
> = {
  read: readPermissions,
  write: [...readPermissions, "time-entry:write-own"],
};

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
  new Set(scopes.flatMap((scope) => oauthScopePermissions[scope]));

export const requiredOauthScope = (
  permissions: ReadonlyArray<WorkspacePermission>
) =>
  Array.findFirst(OauthScope.literals, (scope) =>
    permissions.every((permission) =>
      oauthScopePermissions[scope].includes(permission)
    )
  );
