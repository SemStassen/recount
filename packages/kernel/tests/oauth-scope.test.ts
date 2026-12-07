import { describe, expect, it } from "@effect/vitest";
import { Option } from "effect";

import {
  OauthScope,
  oauthScopesSatisfy,
  parseOauthScopes,
  requiredOauthScope,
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
  it("maps read and write scopes to their workspace permission allowlists with write implying read", () => {
    const readPermissions = resolveOauthPermissions("openid read");
    const writePermissions = resolveOauthPermissions("write");

    expect(readPermissions.has("project:read")).toBe(true);
    expect(readPermissions.has("time-entry:read-own")).toBe(true);
    expect(readPermissions.has("time-entry:write-own")).toBe(false);

    expect(writePermissions.has("project:read")).toBe(true);
    expect(writePermissions.has("time-entry:read-own")).toBe(true);
    expect(writePermissions.has("time-entry:write-own")).toBe(true);
    expect(writePermissions.has("project:write")).toBe(true);
    expect(writePermissions.has("billing:write")).toBe(true);
    expect(writePermissions.has("time-entry:write-all")).toBe(false);
    expect(writePermissions.has("workspace-member:write")).toBe(false);
  });
});

describe(oauthScopesSatisfy, () => {
  it("treats write as satisfying read but not vice versa", () => {
    expect(oauthScopesSatisfy(["read"], "read")).toBe(true);
    expect(oauthScopesSatisfy(["read"], "write")).toBe(false);
    expect(oauthScopesSatisfy(["write"], "read")).toBe(true);
    expect(oauthScopesSatisfy(["write"], "write")).toBe(true);
    expect(oauthScopesSatisfy([], "read")).toBe(false);
  });
});

describe(requiredOauthScope, () => {
  it("picks the narrowest OAuth scope that covers all requested permissions", () => {
    expect(requiredOauthScope(["project:read"])).toStrictEqual(
      Option.some("read")
    );
    expect(
      requiredOauthScope(["budget:read", "billing:read", "spend:read"])
    ).toStrictEqual(Option.some("read"));
    expect(requiredOauthScope(["time-entry:write-own"])).toStrictEqual(
      Option.some("write")
    );
    expect(requiredOauthScope(["project:read", "project:write"])).toStrictEqual(
      Option.some("write")
    );
    expect(requiredOauthScope(["workspace-member:write"])).toStrictEqual(
      Option.none()
    );
  });
});
