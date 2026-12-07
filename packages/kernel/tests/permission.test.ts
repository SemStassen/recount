import { describe, expect, it } from "@effect/vitest";
import { Effect } from "effect";

import { WorkspaceActorAuthorization } from "../src/actors.ts";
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

const makeSessionActor = (
  role: WorkspaceActorShape["role"]
): WorkspaceActorShape => ({
  workspaceId: WorkspaceId.make(generateUuid()),
  workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
  role,
  authorization: WorkspaceActorAuthorization.cases.Session.make({}),
  surface: "app",
});

const makeOauthGrantActor = (
  role: WorkspaceActorShape["role"],
  scopes: ReadonlyArray<OauthScope>
): WorkspaceActorShape => ({
  workspaceId: WorkspaceId.make(generateUuid()),
  workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
  role,
  authorization: WorkspaceActorAuthorization.cases.OauthGrant.make({
    scopes,
    clientId: "test-client",
  }),
  surface: "mcp",
});

const permissionsOf = (actor: WorkspaceActorShape) =>
  new Set(
    WorkspacePermission.literals.filter((permission) =>
      actorHasPermission(actor, permission)
    )
  );

describe(actorHasPermission, () => {
  it("grants all role permissions to a session", () => {
    const admin = makeSessionActor("admin");
    const member = makeSessionActor("member");

    expect(actorHasPermission(admin, "time-entry:write-all")).toBe(true);
    expect(actorHasPermission(admin, "billing:read")).toBe(true);
    expect(actorHasPermission(member, "time-entry:write-own")).toBe(true);
    expect(actorHasPermission(member, "billing:read")).toBe(false);
  });

  it.each(WorkspaceRole.literals)(
    "gives a %s with a session exactly the role's permissions",
    (role) => {
      expect(permissionsOf(makeSessionActor(role))).toStrictEqual(
        new Set(
          WorkspacePermission.literals.filter((permission) =>
            hasPermission(role, permission)
          )
        )
      );
    }
  );

  it("gives an owner with the read scope exactly the read permissions", () => {
    expect(permissionsOf(makeOauthGrantActor("owner", ["read"]))).toStrictEqual(
      permissionsOfOauthScopes(["read"])
    );
  });

  it("narrows an admin to the permissions of the granted scopes", () => {
    const readAdmin = makeOauthGrantActor("admin", ["read"]);
    const writeAdmin = makeOauthGrantActor("admin", ["write"]);

    expect(actorHasPermission(readAdmin, "billing:read")).toBe(true);
    expect(actorHasPermission(readAdmin, "time-entry:write-own")).toBe(false);
    expect(actorHasPermission(writeAdmin, "billing:read")).toBe(true);
    expect(actorHasPermission(writeAdmin, "time-entry:write-own")).toBe(true);
    expect(actorHasPermission(writeAdmin, "time-entry:write-all")).toBe(false);
    expect(actorHasPermission(writeAdmin, "billing:write")).toBe(false);
  });

  it("never elevates a member beyond their Workspace Role", () => {
    expect(
      actorHasPermission(
        makeOauthGrantActor("member", ["read"]),
        "billing:read"
      )
    ).toBe(false);

    const writeMember = makeOauthGrantActor("member", ["read", "write"]);

    expect(actorHasPermission(writeMember, "time-entry:write-own")).toBe(true);
    expect(actorHasPermission(writeMember, "project:read")).toBe(true);
    expect(actorHasPermission(writeMember, "billing:read")).toBe(false);
    expect(actorHasPermission(writeMember, "spend:read")).toBe(false);
  });

  it("grants nothing when the grant holds no Recount scope", () => {
    expect(permissionsOf(makeOauthGrantActor("owner", [])).size).toBe(0);
  });
});

describe(requirePermission, () => {
  it.effect("refuses an admin whose grant omits the permission", () =>
    Effect.gen(function* () {
      const readAdmin = makeOauthGrantActor("admin", ["read"]);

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
      const readAdmin = makeOauthGrantActor("admin", ["read"]);

      yield* requirePermission(readAdmin, "billing:read");
    })
  );
});
