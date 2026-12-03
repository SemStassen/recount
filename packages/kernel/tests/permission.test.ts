import { describe, expect, it } from "@effect/vitest";
import { Effect } from "effect";

import type { WorkspaceActorShape } from "../src/actors.ts";
import { WorkspaceId, WorkspaceMemberId } from "../src/ids.ts";
import {
  actorHasPermission,
  AuthorizationError,
  requirePermission,
} from "../src/permission.ts";
import type { WorkspacePermission } from "../src/permission.ts";
import { generateUuid } from "../src/utils.ts";

const makeActor = (
  role: WorkspaceActorShape["role"],
  grantedPermissions?: ReadonlySet<WorkspacePermission>
): WorkspaceActorShape => ({
  workspaceId: WorkspaceId.make(generateUuid()),
  workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
  role,
  ...(grantedPermissions !== undefined && { grantedPermissions }),
});

describe(actorHasPermission, () => {
  it("grants all role permissions when grantedPermissions is absent", () => {
    const admin = makeActor("admin");
    const member = makeActor("member");

    expect(actorHasPermission(admin, "time-entry:write-all")).toBe(true);
    expect(actorHasPermission(admin, "billing:read")).toBe(true);
    expect(actorHasPermission(member, "time-entry:write-own")).toBe(true);
    expect(actorHasPermission(member, "billing:read")).toBe(false);
  });

  it("intersects admin role permissions with grantedPermissions", () => {
    const attenuatedAdmin = makeActor("admin", new Set(["billing:read"]));

    expect(actorHasPermission(attenuatedAdmin, "billing:read")).toBe(true);
    expect(actorHasPermission(attenuatedAdmin, "time-entry:write-all")).toBe(
      false
    );
    expect(actorHasPermission(attenuatedAdmin, "billing:write")).toBe(false);
  });

  it("never elevates a member beyond their Workspace Role", () => {
    const memberWithAdminGrant = makeActor(
      "member",
      new Set(["billing:read", "time-entry:write-all"])
    );

    expect(actorHasPermission(memberWithAdminGrant, "billing:read")).toBe(
      false
    );
    expect(
      actorHasPermission(memberWithAdminGrant, "time-entry:write-all")
    ).toBe(false);
  });
});

describe(requirePermission, () => {
  it.effect(
    "refuses an admin whose attenuated grant omits the permission",
    () =>
      Effect.gen(function* () {
        const attenuatedAdmin = makeActor("admin", new Set(["billing:read"]));

        const error = yield* requirePermission(
          attenuatedAdmin,
          "billing:write"
        ).pipe(Effect.flip);

        expect(error).toStrictEqual(
          new AuthorizationError({ permission: "billing:write" })
        );
      })
  );

  it.effect(
    "allows an admin whose attenuated grant includes the permission",
    () =>
      Effect.gen(function* () {
        const attenuatedAdmin = makeActor("admin", new Set(["billing:read"]));

        yield* requirePermission(attenuatedAdmin, "billing:read");
      })
  );
});
