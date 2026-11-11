import { describe, expect, it } from "@effect/vitest";
import {
  Database,
  timeEntriesTable,
  usersTable,
  workspaceMembersTable,
} from "@recount/db";
import { StartTimerCommand } from "@recount/domain/time-tracking";
import {
  LastWorkspaceOwnerError,
  RemoveWorkspaceMemberCommand,
} from "@recount/domain/workspace-member";
import {
  AuthorizationError,
  generateUuid,
  TimeEntryId,
  WorkspaceInvitationId,
} from "@recount/kernel";
import type { WorkspaceMemberId } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { eq } from "drizzle-orm";
import { DateTime, Effect } from "effect";

import { seedCompletedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import type { WorkspaceMemberSeed } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { WorkspaceActorResolver } from "../../src/auth/workspace-actor-resolver.ts";
import {
  InviteWorkspaceMemberCommand,
  WorkspaceInvitationManagementOperations,
  WorkspaceInvitationRecipientOperations,
} from "../../src/capabilities/workspace-invitation/index.ts";
import {
  asMember,
  asUser,
  dispatchAs,
  pgliteRuntimeTestLayer,
  unexpectedMailer,
} from "../harness/runtime.ts";

const removedAt = DateTime.makeUnsafe("2026-11-11T12:00:00Z");

const remove = (
  by: WorkspaceMemberSeed,
  workspaceMemberId: WorkspaceMemberId
) =>
  dispatchAs(by)(
    RemoveWorkspaceMemberCommand.make({
      input: { workspaceMemberId, removedAt },
    })
  );

const storedMember = Effect.fnUntraced(function* (
  workspaceMemberId: WorkspaceMemberId
) {
  const database = yield* Database;

  const [row] = yield* database.drizzle
    .select()
    .from(workspaceMembersTable)
    .where(eq(workspaceMembersTable.id, workspaceMemberId))
    .execute();

  return row;
});

describe("removing a Workspace Member", () => {
  it.effect(
    "keeps the Member and their hours, stops their Timer and takes away access",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const admin = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const completed = yield* seedCompletedTimeEntry({
          member,
          startedAt: DateTime.makeUnsafe("2026-11-10T09:00:00Z"),
          stoppedAt: DateTime.makeUnsafe("2026-11-10T10:00:00Z"),
        });

        const timerId = TimeEntryId.make(generateUuid());
        const timerStartedAt = DateTime.makeUnsafe("2026-11-11T09:00:00Z");

        yield* dispatchAs(member)(
          StartTimerCommand.make({
            input: { id: timerId, startedAt: timerStartedAt },
          })
        );

        yield* remove(admin, member.activeWorkspaceMember.id);

        const stored = yield* storedMember(member.activeWorkspaceMember.id);

        expect(stored).toMatchObject({
          status: "inactive",
          userId: null,
          role: null,
          formerUserId: member.user.id,
          username: member.activeWorkspaceMember.username,
        });

        const database = yield* Database;

        const entries = yield* database.drizzle
          .select()
          .from(timeEntriesTable)
          .where(
            eq(
              timeEntriesTable.workspaceMemberId,
              member.activeWorkspaceMember.id
            )
          )
          .execute();

        expect(entries.map(({ id }) => id).toSorted()).toStrictEqual(
          [completed.id, timerId].toSorted()
        );
        expect(
          entries.find(({ id }) => id === timerId)?.stoppedAt
        ).toStrictEqual(DateTime.toDate(removedAt));

        const resolution = yield* WorkspaceActorResolver.pipe(
          Effect.flatMap((workspaceActorResolver) =>
            workspaceActorResolver.resolve({
              userId: member.user.id,
              workspaceId: workspace.id,
            })
          ),
          Effect.provide(WorkspaceActorResolver.layer),
          Effect.flip
        );

        expect(resolution._tag).toBe(
          "runtime-server/WorkspaceAccessDeniedError"
        );

        const repeated = yield* remove(admin, member.activeWorkspaceMember.id);

        expect(repeated).toBe("Applied");
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("lets a Member leave but not remove others", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();
      yield* seedUserWithWorkspaceMembership({ workspace, role: "owner" });

      const member = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const otherMember = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const refusal = yield* remove(
        member,
        otherMember.activeWorkspaceMember.id
      ).pipe(Effect.flip);

      expect(refusal).toStrictEqual(
        new AuthorizationError({ permission: "manageMembers" })
      );

      yield* remove(member, member.activeWorkspaceMember.id);

      expect(
        (yield* storedMember(member.activeWorkspaceMember.id))?.status
      ).toBe("inactive");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("keeps an Admin from removing an Owner", () =>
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

      const refusal = yield* remove(admin, owner.activeWorkspaceMember.id).pipe(
        Effect.flip
      );

      expect(refusal).toStrictEqual(new AuthorizationError());
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("keeps one Owner in every Workspace", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const refusal = yield* remove(owner, owner.activeWorkspaceMember.id).pipe(
        Effect.flip
      );

      expect(refusal).toStrictEqual(
        new LastWorkspaceOwnerError({
          workspaceMemberId: owner.activeWorkspaceMember.id,
        })
      );

      const secondOwner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      yield* remove(secondOwner, owner.activeWorkspaceMember.id);

      expect(
        (yield* storedMember(owner.activeWorkspaceMember.id))?.status
      ).toBe("inactive");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "lets an invitation to the former User claim the same Member as a Member",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const formerAdmin = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        yield* remove(owner, formerAdmin.activeWorkspaceMember.id);

        const invitation = yield* WorkspaceInvitationManagementOperations.pipe(
          Effect.flatMap((operations) =>
            operations.invite(
              InviteWorkspaceMemberCommand.make({
                input: {
                  id: WorkspaceInvitationId.make(generateUuid()),
                  email: formerAdmin.user.email,
                },
              })
            )
          ),
          asMember(owner)
        );

        expect(invitation.inactiveWorkspaceMemberId).toBe(
          formerAdmin.activeWorkspaceMember.id
        );

        yield* WorkspaceInvitationRecipientOperations.pipe(
          Effect.flatMap((operations) =>
            operations.accept({ id: invitation.id })
          ),
          asUser(formerAdmin.user)
        );

        const stored = yield* storedMember(
          formerAdmin.activeWorkspaceMember.id
        );

        expect(stored).toMatchObject({
          status: "active",
          userId: formerAdmin.user.id,
          role: "member",
          formerUserId: null,
        });
      }).pipe(
        Effect.provideService(
          Mailer,
          Mailer.of({
            ...unexpectedMailer,
            sendWorkspaceInvitation: () => Effect.void,
          })
        ),
        Effect.provide(pgliteRuntimeTestLayer)
      )
  );

  it.effect(
    "blocks deleting a User with access, and forgets the former User once deleted",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const database = yield* Database;

        const deleteUser = database.drizzle
          .delete(usersTable)
          .where(eq(usersTable.id, member.user.id))
          .execute();

        expect((yield* Effect.exit(deleteUser))._tag).toBe("Failure");

        yield* remove(owner, member.activeWorkspaceMember.id);
        yield* deleteUser;

        const stored = yield* storedMember(member.activeWorkspaceMember.id);

        expect(stored).toMatchObject({
          status: "inactive",
          formerUserId: null,
        });
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
