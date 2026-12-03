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

    expect(actorHasPermission(admin, "timeEntries:writeAll")).toBe(true);
    expect(actorHasPermission(admin, "economics:read")).toBe(true);
    expect(actorHasPermission(member, "timeEntries:writeOwn")).toBe(true);
    expect(actorHasPermission(member, "economics:read")).toBe(false);
  });

  it("intersects admin role permissions with grantedPermissions", () => {
    const attenuatedAdmin = makeActor("admin", new Set(["economics:read"]));

    expect(actorHasPermission(attenuatedAdmin, "economics:read")).toBe(true);
    expect(actorHasPermission(attenuatedAdmin, "timeEntries:writeAll")).toBe(
      false
    );
    expect(actorHasPermission(attenuatedAdmin, "billing:write")).toBe(false);
  });

  it("never elevates a member beyond their Workspace Role", () => {
    const memberWithAdminGrant = makeActor(
      "member",
      new Set(["economics:read", "timeEntries:writeAll"])
    );

    expect(actorHasPermission(memberWithAdminGrant, "economics:read")).toBe(
      false
    );
    expect(
      actorHasPermission(memberWithAdminGrant, "timeEntries:writeAll")
    ).toBe(false);
  });
});

describe(requirePermission, () => {
  it.effect(
    "refuses an admin whose attenuated grant omits the permission",
    () =>
      Effect.gen(function* () {
        const attenuatedAdmin = makeActor("admin", new Set(["economics:read"]));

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
        const attenuatedAdmin = makeActor("admin", new Set(["economics:read"]));

        yield* requirePermission(attenuatedAdmin, "economics:read");
      })
  );
});
