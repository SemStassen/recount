import { describe, expect, it } from "@effect/vitest";
import { Option } from "effect";

import {
  OauthScope,
  parseOauthScopes,
  permissionsOfOauthScopes,
  requiredOauthScope,
} from "../src/oauth-scope.ts";

const readPermissions = new Set([
  "activity:read",
  "billing:read",
  "budget:read",
  "client:read",
  "project:read",
  "spend:read",
  "time-entry:read-own",
  "workspace-member:read",
]);

describe(parseOauthScopes, () => {
  it("parses valid OAuth scopes from space-separated strings and ignores unknown or OIDC scopes", () => {
    expect(
      parseOauthScopes(
        `  openid profile\toffline_access ${OauthScope.literals.join("   ")} unknown:scope  `
      )
    ).toStrictEqual(OauthScope.literals);
  });
});

describe(permissionsOfOauthScopes, () => {
  it("grants the read permissions with read", () => {
    expect(permissionsOfOauthScopes(["read"])).toStrictEqual(readPermissions);
  });

  it("grants every read permission and writes to the actor's own Time Entries with write", () => {
    expect(permissionsOfOauthScopes(["write"])).toStrictEqual(
      new Set([...readPermissions, "time-entry:write-own"])
    );
  });
});

describe(requiredOauthScope, () => {
  it.each(OauthScope.literals)(
    "requires %s for the permissions it grants",
    (scope) => {
      expect(
        requiredOauthScope([...permissionsOfOauthScopes([scope])])
      ).toStrictEqual(Option.some(scope));
    }
  );

  it("requires the smallest scope that grants every permission", () => {
    expect(requiredOauthScope(["project:read"])).toStrictEqual(
      Option.some("read")
    );
    expect(
      requiredOauthScope(["time-entry:read-own", "time-entry:write-own"])
    ).toStrictEqual(Option.some("write"));
    expect(requiredOauthScope(["billing:write"])).toStrictEqual(Option.none());
  });
});
