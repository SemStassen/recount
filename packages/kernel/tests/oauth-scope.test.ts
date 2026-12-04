import { describe, expect, it } from "@effect/vitest";

import { OauthScope, parseOauthScopes } from "../src/oauth-scope.ts";

describe(parseOauthScopes, () => {
  it("parses valid OAuth scopes from space-separated strings and ignores unknown or OIDC scopes", () => {
    expect(
      parseOauthScopes(
        `  openid profile\toffline_access ${OauthScope.literals.join("   ")} unknown:scope  `
      )
    ).toStrictEqual(OauthScope.literals);
  });
});
