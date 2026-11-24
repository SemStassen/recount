import { describe, expect, it } from "@effect/vitest";
import {
  Database,
  workspaceMemberLinksTable,
  workspaceMembersTable,
} from "@recount/db";
import { untilAdvisoryLockWaiters } from "@recount/db/tests/harness/postgres";
import {
  AcceptWorkspaceInvitationCommand,
  SendWorkspaceInvitationCommand,
} from "@recount/domain/workspace-invitation";
import {
  EmailAddress,
  generateUuid,
  Transaction,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { eq } from "drizzle-orm";
import { Effect, Fiber, Latch } from "effect";

import { seedUser } from "../../seed/user.ts";
import {
  seedInactiveWorkspaceMember,
  seedUserWithWorkspaceMembership,
} from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  WorkspaceInvitationManagementOperations,
  WorkspaceInvitationRecipientOperations,
} from "../../src/capabilities/workspace-invitation/index.ts";
import {
  asWorkspaceMember,
  asUser,
  postgresRuntimeTestLayer,
  unexpectedMailer,
} from "../harness/runtime.ts";

describe("Concurrent invitation acceptance", () => {
  // Live clock: the lock check below polls Postgres on a real schedule.
  it.live(
    "lets one User claim an Inactive Workspace Member whose links hold both emails and admits the other as a new Member",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const transaction = yield* Transaction;

        const workspace = yield* seedWorkspace();

        const admin = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const firstUser = yield* seedUser({ fullName: "First Person" });
        const secondUser = yield* seedUser({ fullName: "Second Person" });

        const inactiveWorkspaceMember = yield* seedInactiveWorkspaceMember({
          workspace,
          email: firstUser.email,
          username: "Inactive Person",
        });

        yield* transaction.withTransaction(workspace.id)(
          database.drizzle
            .insert(workspaceMemberLinksTable)
            .values({
              workspaceId: workspace.id,
              workspaceMemberId: inactiveWorkspaceMember.id,
              provider: "harvest",
              externalScopeId: "harvest",
              externalPersonId: generateUuid(),
              email: EmailAddress.make(secondUser.email),
            })
            .execute()
        );

        const workspaceInvitationManagementOperations =
          yield* WorkspaceInvitationManagementOperations.pipe(
            asWorkspaceMember(admin)
          );

        const invite = (email: EmailAddress) =>
          workspaceInvitationManagementOperations.send(
            SendWorkspaceInvitationCommand.make({
              workspaceInvitationId: WorkspaceInvitationId.make(generateUuid()),
              email,
            })
          );

        const firstInvitation = yield* invite(firstUser.email);
        const secondInvitation = yield* invite(secondUser.email);

        const workspaceHeld = yield* Latch.make();
        const releaseWorkspace = yield* Latch.make();

        const workspaceHolder = yield* Effect.forkScoped(
          transaction.withTransaction(workspace.id)(
            Effect.gen(function* () {
              yield* workspaceHeld.open;
              yield* releaseWorkspace.await;
            })
          )
        );

        yield* workspaceHeld.await;

        const acceptances = yield* Effect.forkScoped(
          Effect.all(
            [
              WorkspaceInvitationRecipientOperations.pipe(
                Effect.flatMap((operations) =>
                  operations.accept(
                    AcceptWorkspaceInvitationCommand.make({
                      workspaceInvitationId: firstInvitation.id,
                    })
                  )
                ),
                asUser(firstUser)
              ),
              WorkspaceInvitationRecipientOperations.pipe(
                Effect.flatMap((operations) =>
                  operations.accept(
                    AcceptWorkspaceInvitationCommand.make({
                      workspaceInvitationId: secondInvitation.id,
                    })
                  )
                ),
                asUser(secondUser)
              ),
            ],
            { concurrency: "unbounded" }
          )
        );

        yield* untilAdvisoryLockWaiters(2);

        yield* releaseWorkspace.open;
        yield* Fiber.join(workspaceHolder);
        yield* Fiber.join(acceptances);

        const members = yield* database.drizzle
          .select()
          .from(workspaceMembersTable)
          .where(eq(workspaceMembersTable.workspaceId, workspace.id))
          .execute();

        const claimedWorkspaceMember = members.find(
          (member) => member.id === inactiveWorkspaceMember.id
        );

        expect(claimedWorkspaceMember?.status).toBe("active");
        expect(
          new Set(
            members
              .filter((member) => member.status === "active")
              .map((member) => member.userId)
          )
        ).toStrictEqual(new Set([admin.user.id, firstUser.id, secondUser.id]));
      }).pipe(
        Effect.scoped,
        Effect.provideService(Mailer, {
          ...unexpectedMailer,
          sendWorkspaceInvitation: () => Effect.void,
        }),
        Effect.provide(postgresRuntimeTestLayer)
      )
  );
});
