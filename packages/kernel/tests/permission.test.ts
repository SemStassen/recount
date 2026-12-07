import { describe, expect, it } from "@effect/vitest";
import { Effect } from "effect";

import { makeWorkspaceActor } from "../src/actors.ts";
import type { WorkspaceActorShape } from "../src/actors.ts";
import { WorkspaceId, WorkspaceMemberId } from "../src/ids.ts";
import type { OauthScope } from "../src/oauth-scope.ts";
import { permissionsOfOauthScopes } from "../src/oauth-scope.ts";
import {
  actorHasPermission,
  AuthorizationError,
  hasPermission,
  requirePermission,
  WorkspacePermission,
} from "../src/permission.ts";
import { WorkspaceRole } from "../src/primitives.ts";
import { generateUuid } from "../src/utils.ts";

const makeActor = (
  role: WorkspaceActorShape["role"],
  grantedOauthScopes?: ReadonlyArray<OauthScope>
) =>
  makeWorkspaceActor({
    workspaceId: WorkspaceId.make(generateUuid()),
    workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
    role,
    ...(grantedOauthScopes !== undefined && { grantedOauthScopes }),
  });

describe(actorHasPermission, () => {
  it("grants all role permissions without an OAuth grant", () => {
    const admin = makeActor("admin");
    const member = makeActor("member");

    expect(actorHasPermission(admin, "time-entry:write-all")).toBe(true);
    expect(actorHasPermission(admin, "billing:read")).toBe(true);
    expect(actorHasPermission(member, "time-entry:write-own")).toBe(true);
    expect(actorHasPermission(member, "billing:read")).toBe(false);
  });

  it.each(WorkspaceRole.literals)(
    "gives a %s without an OAuth grant exactly the role's permissions",
    (role) => {
      expect(makeActor(role).permissions).toStrictEqual(
        new Set(
          WorkspacePermission.literals.filter((permission) =>
            hasPermission(role, permission)
          )
        )
      );
    }
  );

  it("gives an owner with the read scope exactly the read permissions", () => {
    expect(makeActor("owner", ["read"]).permissions).toStrictEqual(
      permissionsOfOauthScopes(["read"])
    );
  });

  it("narrows an admin to the permissions of the granted scopes", () => {
    const readAdmin = makeActor("admin", ["read"]);
    const writeAdmin = makeActor("admin", ["write"]);

    expect(actorHasPermission(readAdmin, "billing:read")).toBe(true);
    expect(actorHasPermission(readAdmin, "time-entry:write-own")).toBe(false);
    expect(actorHasPermission(writeAdmin, "billing:read")).toBe(true);
    expect(actorHasPermission(writeAdmin, "time-entry:write-own")).toBe(true);
    expect(actorHasPermission(writeAdmin, "time-entry:write-all")).toBe(false);
    expect(actorHasPermission(writeAdmin, "billing:write")).toBe(false);
  });

  it("never elevates a member beyond their Workspace Role", () => {
    expect(
      actorHasPermission(makeActor("member", ["read"]), "billing:read")
    ).toBe(false);

    const writeMember = makeActor("member", ["read", "write"]);

    expect(actorHasPermission(writeMember, "time-entry:write-own")).toBe(true);
    expect(actorHasPermission(writeMember, "project:read")).toBe(true);
    expect(actorHasPermission(writeMember, "billing:read")).toBe(false);
    expect(actorHasPermission(writeMember, "spend:read")).toBe(false);
  });

  it("grants nothing when the grant holds no Recount scope", () => {
    expect(makeActor("owner", []).permissions.size).toBe(0);
  });
});

describe(requirePermission, () => {
  it.effect("refuses an admin whose grant omits the permission", () =>
    Effect.gen(function* () {
      const readAdmin = makeActor("admin", ["read"]);

      const error = yield* requirePermission(
        readAdmin,
        "time-entry:write-own"
      ).pipe(Effect.flip);

      expect(error).toStrictEqual(
        new AuthorizationError({ permission: "time-entry:write-own" })
      );
    })
  );

  it.effect("allows an admin whose grant includes the permission", () =>
    Effect.gen(function* () {
      const readAdmin = makeActor("admin", ["read"]);

      yield* requirePermission(readAdmin, "billing:read");
    })
  );
});
