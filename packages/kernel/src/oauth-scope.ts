import { Schema, String } from "effect";

import { WorkspacePermission } from "./permission.ts";

export const OauthScope = WorkspacePermission.pick([
  "activity:read",
  "billing:read",
  "budget:read",
  "client:read",
  "project:read",
  "spend:read",
  "time-entry:read-own",
  "time-entry:write-own",
  "workspace-member:read",
]);

export type OauthScope = typeof OauthScope.Type;

export const parseOauthScopes = (
  rawScopes: string | ReadonlyArray<string>
): ReadonlyArray<OauthScope> => {
  const tokens = Schema.is(Schema.String)(rawScopes)
    ? rawScopes.split(/\s+/u).filter(String.isNonEmpty)
    : rawScopes;

  return tokens.filter(Schema.is(OauthScope));
};
