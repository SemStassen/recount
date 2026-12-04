import { describe, expect, it } from "@effect/vitest";

import {
  OauthScope,
  parseOauthScopes,
  resolveOauthPermissions,
} from "../src/oauth-scope.ts";

describe(parseOauthScopes, () => {
  it("parses valid OAuth scopes from space-separated strings and ignores unknown or OIDC scopes", () => {
    expect(
      parseOauthScopes(
        `  openid profile\toffline_access ${OauthScope.literals.join("   ")} unknown:scope  `
      )
    ).toStrictEqual(OauthScope.literals);
  });
});

describe(resolveOauthPermissions, () => {
  it("maps read and write scopes to their workspace permission allowlists", () => {
    const readPermissions = resolveOauthPermissions("openid read");
    const writePermissions = resolveOauthPermissions("write");

    expect(readPermissions.has("project:read")).toBe(true);
    expect(readPermissions.has("time-entry:read-own")).toBe(true);
    expect(readPermissions.has("time-entry:write-own")).toBe(false);

    expect(writePermissions.has("time-entry:read-own")).toBe(false);
    expect(writePermissions.has("time-entry:write-own")).toBe(true);
    expect(writePermissions.has("project:write")).toBe(true);
    expect(writePermissions.has("billing:write")).toBe(true);
    expect(writePermissions.has("time-entry:write-all")).toBe(false);
    expect(writePermissions.has("workspace-member:write")).toBe(false);
  });
});
