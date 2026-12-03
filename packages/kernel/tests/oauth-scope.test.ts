import { describe, expect, it } from "@effect/vitest";
import { Schema } from "effect";

import { OauthScope, parseOauthScopes } from "../src/oauth-scope.ts";
import { WorkspacePermission } from "../src/permission.ts";

describe(parseOauthScopes, () => {
  it("parses valid OAuth scopes from space-separated strings and ignores unknown or OIDC scopes", () => {
    const sampleScopes = OauthScope.literals.slice(0, 2);

    expect(
      parseOauthScopes(
        `  openid profile\toffline_access ${sampleScopes.join("   ")} unknown:scope  `
      )
    ).toStrictEqual(sampleScopes);
  });

  it("keeps every canonical OAuth scope and excludes non-OAuth workspace permissions", () => {
    const nonOauthPermissions = WorkspacePermission.literals.filter(
      (permission) => !Schema.is(OauthScope)(permission)
    );

    expect(nonOauthPermissions.length).toBeGreaterThan(0);
    expect(parseOauthScopes(WorkspacePermission.literals)).toStrictEqual(
      OauthScope.literals
    );
  });
});
