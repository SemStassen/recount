import { Schema, String } from "effect";

import type { WorkspacePermission } from "./permission.ts";

export const OauthScope = Schema.Literals(["read", "write"]);

export type OauthScope = typeof OauthScope.Type;

const oauthScopePermissions: Record<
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
