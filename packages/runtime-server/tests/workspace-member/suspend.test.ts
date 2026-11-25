import { describe, expect, it } from "@effect/vitest";
import {
  Database,
  timeEntriesTable,
  usersTable,
  workspaceMemberLinksTable,
  workspaceMembersTable,
} from "@recount/db";
import {
  AcceptWorkspaceInvitationCommand,
  SendWorkspaceInvitationCommand,
} from "@recount/domain/workspace-invitation";
import {
  LastWorkspaceOwnerError,
  LeaveWorkspaceCommand,
  SuspendWorkspaceMemberCommand,
} from "@recount/domain/workspace-member";
import {
  AuthorizationError,
  EmailAddress,
  generateUuid,
  Transaction,
  WorkspaceAccessDeniedError,
  WorkspaceInvitationId,
} from "@recount/kernel";
import type { WorkspaceMemberId } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { eq } from "drizzle-orm";
import { Array, DateTime, Effect, Ref } from "effect";

import { WorkspaceActorResolver } from "#auth";

import { seedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import type { SeededWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  WorkspaceInvitationManagementOperations,
  WorkspaceInvitationRecipientOperations,
} from "../../src/capabilities/workspace-invitation/index.ts";
import {
  WorkspaceMemberManagementOperations,
  WorkspaceMemberQueries,
} from "../../src/capabilities/workspace-member/index.ts";
import {
  asWorkspaceMember,
  asUser,
  pgliteRuntimeTestLayer,
  unexpectedMailer,
} from "../harness/runtime.ts";

/** Suspends and returns the addresses that the suspension mailed. */
const suspend = Effect.fnUntraced(function* (
  by: SeededWorkspaceMember,
  workspaceMemberId: WorkspaceMemberId
) {
  const suspensionEmails = yield* Ref.make<ReadonlyArray<EmailAddress>>([]);

  yield* WorkspaceMemberManagementOperations.pipe(
    Effect.flatMap((operations) =>
      operations.suspend(
        SuspendWorkspaceMemberCommand.make({ workspaceMemberId })
      )
    ),
    asWorkspaceMember(by),
    Effect.provideService(
      Mailer,
      Mailer.of({
        ...unexpectedMailer,
        sendWorkspaceMemberSuspended: ({ email }) =>
          Ref.update(suspensionEmails, Array.append(email)),
      })
    )
  );

  return yield* Ref.get(suspensionEmails);
});

const leave = (member: SeededWorkspaceMember) =>
  WorkspaceMemberManagementOperations.pipe(
    Effect.flatMap((operations) =>
      operations.leave(LeaveWorkspaceCommand.make({}))
    ),
    asWorkspaceMember(member)
  );

const storedWorkspaceMember = Effect.fnUntraced(function* (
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

describe("suspending a Workspace Member", () => {
  it.effect("keeps the Member and their hours and takes away access", () =>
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

      const timeEntry = yield* seedTimeEntry({
        member,
        interval: {
          start: DateTime.makeUnsafe("2026-11-10T09:00:00Z"),
          end: DateTime.makeUnsafe("2026-11-10T10:00:00Z"),
        },
      });

      const suspensionEmails = yield* suspend(
        admin,
        member.activeWorkspaceMember.id
      );

      expect(suspensionEmails).toStrictEqual([member.user.email]);

      const stored = yield* storedWorkspaceMember(
        member.activeWorkspaceMember.id
      );

      expect(stored).toMatchObject({
        status: "inactive",
        userId: member.user.id,
        role: null,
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

      expect(entries.map(({ id }) => id)).toStrictEqual([timeEntry.id]);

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

      expect(resolution._tag).toBe("auth/WorkspaceAccessDeniedError");

      const repeatedSuspensionEmails = yield* suspend(
        admin,
        member.activeWorkspaceMember.id
      );

      expect(
        (yield* storedWorkspaceMember(member.activeWorkspaceMember.id))?.status
      ).toBe("inactive");
      expect(repeatedSuspensionEmails).toStrictEqual([]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "lists only the User's email for a suspended Workspace Member, for every Member",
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

        const suspended = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const database = yield* Database;
        const transaction = yield* Transaction;
        const sourceEmail = EmailAddress.make("source-address@example.com");

        yield* database.drizzle
          .insert(workspaceMemberLinksTable)
          .values({
            workspaceId: workspace.id,
            workspaceMemberId: suspended.activeWorkspaceMember.id,
            provider: "float",
            externalScopeId: "float",
            externalPersonId: generateUuid(),
            email: sourceEmail,
          })
          .execute()
          .pipe(transaction.withTransaction(workspace.id));

        yield* suspend(admin, suspended.activeWorkspaceMember.id);

        const listMembers = WorkspaceMemberQueries.pipe(
          Effect.flatMap(
            (workspaceMemberQueries) => workspaceMemberQueries.list
          )
        );

        const seenByWorkspaceMember = yield* listMembers.pipe(
          asWorkspaceMember(member)
        );

        expect(
          seenByWorkspaceMember.find(
            ({ id }) => id === suspended.activeWorkspaceMember.id
          )
        ).toMatchObject({ emails: [suspended.user.email] });

        // Only its own User claims a suspended Workspace Member, so its source email finds nobody.
        const invitation = yield* WorkspaceInvitationManagementOperations.pipe(
          Effect.flatMap((operations) =>
            operations.send(
              SendWorkspaceInvitationCommand.make({
                workspaceInvitationId:
                  WorkspaceInvitationId.make(generateUuid()),
                email: sourceEmail,
              })
            )
          ),
          asWorkspaceMember(admin)
        );

        expect(invitation.inactiveWorkspaceMemberId).toBeNull();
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

  it.effect("lets a Member leave but not suspend others", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();
      yield* seedUserWithWorkspaceMembership({ workspace, role: "owner" });

      const member = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const otherWorkspaceMember = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const refusal = yield* suspend(
        member,
        otherWorkspaceMember.activeWorkspaceMember.id
      ).pipe(Effect.flip);

      expect(refusal).toStrictEqual(
        new AuthorizationError({ permission: "manageWorkspaceMembers" })
      );

      yield* leave(member);

      const repeatedLeave = yield* leave(member).pipe(Effect.flip);

      expect(repeatedLeave).toStrictEqual(
        new WorkspaceAccessDeniedError({ workspaceId: workspace.id })
      );

      expect(
        (yield* storedWorkspaceMember(member.activeWorkspaceMember.id))?.status
      ).toBe("inactive");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "keeps an Admin from suspending an Owner, and a suspended Admin from suspending anyone",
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

        const refusal = yield* suspend(
          admin,
          owner.activeWorkspaceMember.id
        ).pipe(Effect.flip);

        expect(refusal).toStrictEqual(new AuthorizationError());

        yield* suspend(owner, admin.activeWorkspaceMember.id);

        const afterSuspension = yield* suspend(
          admin,
          member.activeWorkspaceMember.id
        ).pipe(Effect.flip);

        expect(afterSuspension).toStrictEqual(
          new WorkspaceAccessDeniedError({ workspaceId: workspace.id })
        );
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("keeps one Owner in every Workspace", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const refusal = yield* leave(owner).pipe(Effect.flip);

      expect(refusal).toStrictEqual(
        new LastWorkspaceOwnerError({
          workspaceMemberId: owner.activeWorkspaceMember.id,
        })
      );

      const secondOwner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const selfSuspension = yield* suspend(
        owner,
        owner.activeWorkspaceMember.id
      ).pipe(Effect.flip);

      expect(selfSuspension).toStrictEqual(new AuthorizationError());

      yield* suspend(secondOwner, owner.activeWorkspaceMember.id);

      expect(
        (yield* storedWorkspaceMember(owner.activeWorkspaceMember.id))?.status
      ).toBe("inactive");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "lets a new invitation claim the same Member as a Member, and an accepted one never again",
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

        yield* suspend(owner, formerAdmin.activeWorkspaceMember.id);

        const invitation = yield* WorkspaceInvitationManagementOperations.pipe(
          Effect.flatMap((operations) =>
            operations.send(
              SendWorkspaceInvitationCommand.make({
                workspaceInvitationId:
                  WorkspaceInvitationId.make(generateUuid()),
                email: formerAdmin.user.email,
              })
            )
          ),
          asWorkspaceMember(owner)
        );

        expect(invitation.inactiveWorkspaceMemberId).toBe(
          formerAdmin.activeWorkspaceMember.id
        );

        yield* WorkspaceInvitationRecipientOperations.pipe(
          Effect.flatMap((operations) =>
            operations.accept(
              AcceptWorkspaceInvitationCommand.make({
                workspaceInvitationId: invitation.id,
              })
            )
          ),
          asUser(formerAdmin.user)
        );

        const stored = yield* storedWorkspaceMember(
          formerAdmin.activeWorkspaceMember.id
        );

        expect(stored).toMatchObject({
          status: "active",
          userId: formerAdmin.user.id,
          role: "member",
        });

        yield* suspend(owner, formerAdmin.activeWorkspaceMember.id);

        const reuse = yield* WorkspaceInvitationRecipientOperations.pipe(
          Effect.flatMap((operations) =>
            operations.accept(
              AcceptWorkspaceInvitationCommand.make({
                workspaceInvitationId: invitation.id,
              })
            )
          ),
          asUser(formerAdmin.user),
          Effect.flip
        );

        expect(reuse._tag).toBe(
          "workspace-invitation/WorkspaceInvitationNotPendingError"
        );
        expect(
          (yield* storedWorkspaceMember(formerAdmin.activeWorkspaceMember.id))
            ?.status
        ).toBe("inactive");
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
    "blocks deleting a User with access, and unlinks a suspended Workspace Member from a deleted User",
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
        const transaction = yield* Transaction;

        const deleteUser = transaction.withTransaction(workspace.id)(
          database.drizzle
            .delete(usersTable)
            .where(eq(usersTable.id, member.user.id))
            .execute()
        );

        expect((yield* Effect.exit(deleteUser))._tag).toBe("Failure");

        yield* suspend(owner, member.activeWorkspaceMember.id);
        yield* deleteUser;

        const stored = yield* storedWorkspaceMember(
          member.activeWorkspaceMember.id
        );

        expect(stored).toMatchObject({
          status: "inactive",
          userId: null,
        });
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
