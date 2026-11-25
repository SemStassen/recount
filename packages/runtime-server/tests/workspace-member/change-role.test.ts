import { describe, expect, it } from "@effect/vitest";
import { Database, workspaceMembersTable } from "@recount/db";
import {
  LastWorkspaceOwnerError,
  WorkspaceMemberNotFoundError,
  ChangeWorkspaceMemberRoleCommand,
  LeaveWorkspaceCommand,
} from "@recount/domain/workspace-member";
import {
  AuthorizationError,
  WorkspaceAccessDeniedError,
} from "@recount/kernel";
import type { WorkspaceMemberId, WorkspaceRole } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Effect } from "effect";

import {
  seedInactiveWorkspaceMember,
  seedUserWithWorkspaceMembership,
} from "../../seed/workspace-member.ts";
import type { SeededWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { WorkspaceMemberManagementOperations } from "../../src/capabilities/workspace-member/index.ts";
import {
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const changeRole = (
  by: SeededWorkspaceMember,
  workspaceMemberId: WorkspaceMemberId,
  role: WorkspaceRole
) =>
  WorkspaceMemberManagementOperations.pipe(
    Effect.flatMap((operations) =>
      operations.changeRole(
        ChangeWorkspaceMemberRoleCommand.make({
          workspaceMemberId,
          role,
        })
      )
    ),
    asWorkspaceMember(by)
  );

const storedRole = Effect.fnUntraced(function* (
  workspaceMemberId: WorkspaceMemberId
) {
  const database = yield* Database;

  const [row] = yield* database.drizzle
    .select({ role: workspaceMembersTable.role })
    .from(workspaceMembersTable)
    .where(eq(workspaceMembersTable.id, workspaceMemberId))
    .execute();

  return row?.role;
});

describe("changing a Workspace Member's role", () => {
  it.effect(
    "lets an Admin give roles up to Admin, never Owner, and decides by the role the Admin has now",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const admin = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        yield* changeRole(admin, member.activeWorkspaceMember.id, "admin");

        const promotedRole = yield* storedRole(member.activeWorkspaceMember.id);

        expect(promotedRole).toBe("admin");

        const promotionToOwner = yield* changeRole(
          admin,
          member.activeWorkspaceMember.id,
          "owner"
        ).pipe(Effect.flip);

        expect(promotionToOwner).toStrictEqual(new AuthorizationError());

        const demotionOfOwner = yield* changeRole(
          admin,
          owner.activeWorkspaceMember.id,
          "member"
        ).pipe(Effect.flip);

        expect(demotionOfOwner).toStrictEqual(new AuthorizationError());
        const ownerRole = yield* storedRole(owner.activeWorkspaceMember.id);

        expect(ownerRole).toBe("owner");

        yield* changeRole(owner, admin.activeWorkspaceMember.id, "member");

        const afterDemotion = yield* changeRole(
          admin,
          member.activeWorkspaceMember.id,
          "member"
        ).pipe(Effect.flip);

        expect(afterDemotion).toStrictEqual(
          new WorkspaceAccessDeniedError({ workspaceId: workspace.id })
        );
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("keeps a Member from changing any role", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const member = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const refusal = yield* changeRole(
        member,
        member.activeWorkspaceMember.id,
        "admin"
      ).pipe(Effect.flip);

      expect(refusal).toStrictEqual(
        new AuthorizationError({ permission: "manageWorkspaceMembers" })
      );
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "hands a Workspace over: the last Owner steps down and leaves only after another Owner exists",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const successor = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const soleOwnerStepsDown = yield* changeRole(
          owner,
          owner.activeWorkspaceMember.id,
          "admin"
        ).pipe(Effect.flip);

        expect(soleOwnerStepsDown).toStrictEqual(
          new LastWorkspaceOwnerError({
            workspaceMemberId: owner.activeWorkspaceMember.id,
          })
        );

        yield* changeRole(owner, successor.activeWorkspaceMember.id, "owner");
        yield* changeRole(owner, owner.activeWorkspaceMember.id, "member");

        const formerOwnerRole = yield* storedRole(
          owner.activeWorkspaceMember.id
        );

        expect(formerOwnerRole).toBe("member");

        yield* WorkspaceMemberManagementOperations.pipe(
          Effect.flatMap((operations) =>
            operations.leave(LeaveWorkspaceCommand.make({}))
          ),
          asWorkspaceMember({
            ...owner,
            actor: {
              ...owner.actor,
              role: "member",
            },
          })
        );

        const successorRole = yield* storedRole(
          successor.activeWorkspaceMember.id
        );

        expect(successorRole).toBe("owner");
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("refuses a Member that is not Active", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const inactiveWorkspaceMember = yield* seedInactiveWorkspaceMember({
        workspace,
        email: "inactive-person@example.com",
        username: "Inactive Person",
      });

      const refusal = yield* changeRole(
        owner,
        inactiveWorkspaceMember.id,
        "member"
      ).pipe(Effect.flip);

      expect(refusal).toStrictEqual(
        new WorkspaceMemberNotFoundError({
          workspaceMemberId: inactiveWorkspaceMember.id,
        })
      );
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
