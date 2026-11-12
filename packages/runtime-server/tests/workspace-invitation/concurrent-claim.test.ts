import { describe, expect, it } from "@effect/vitest";
import {
  Database,
  workspaceMemberLinksTable,
  workspaceMembersTable,
} from "@recount/db";
import {
  EmailAddress,
  generateUuid,
  Transaction,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { eq, sql } from "drizzle-orm";
import { Effect, Fiber, Latch, Schedule } from "effect";

import { seedUser } from "../../seed/user.ts";
import {
  seedImportedWorkspaceMember,
  seedUserWithWorkspaceMembership,
} from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { inWriteOrder } from "../../seed/write-order.ts";
import {
  InviteWorkspaceMemberCommand,
  WorkspaceInvitationManagementOperations,
  WorkspaceInvitationRecipientOperations,
} from "../../src/capabilities/workspace-invitation/index.ts";
import {
  asMember,
  asUser,
  postgresRuntimeTestLayer,
  unexpectedMailer,
} from "../harness/runtime.ts";

describe("Concurrent invitation acceptance", () => {
  // Live clock: the lock check below polls Postgres on a real schedule.
  it.live(
    "lets one User claim an Imported Member whose links hold both emails and admits the other as a new Member",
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

        const importedWorkspaceMember = yield* seedImportedWorkspaceMember({
          workspace,
          email: firstUser.email,
          username: "Imported Person",
        });

        yield* inWriteOrder(
          workspace.id,
          database.drizzle
            .insert(workspaceMemberLinksTable)
            .values({
              workspaceId: workspace.id,
              workspaceMemberId: importedWorkspaceMember.id,
              provider: "harvest",
              externalScopeId: "harvest",
              externalPersonId: generateUuid(),
              email: EmailAddress.make(secondUser.email),
            })
            .execute()
        );

        const workspaceInvitationManagementOperations =
          yield* WorkspaceInvitationManagementOperations.pipe(asMember(admin));

        const invite = (email: EmailAddress) =>
          workspaceInvitationManagementOperations.invite(
            InviteWorkspaceMemberCommand.make({
              input: { id: WorkspaceInvitationId.make(generateUuid()), email },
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
                  operations.accept({ id: firstInvitation.id })
                ),
                asUser(firstUser)
              ),
              WorkspaceInvitationRecipientOperations.pipe(
                Effect.flatMap((operations) =>
                  operations.accept({ id: secondInvitation.id })
                ),
                asUser(secondUser)
              ),
            ],
            { concurrency: "unbounded" }
          )
        );

        yield* database.drizzle
          .execute<{ waiting: number }>(
            sql`
              select count(*)::int as waiting from pg_stat_activity
              where datname = current_database() and wait_event_type = 'Lock'
            `,
            "objects"
          )
          .pipe(
            Effect.orDie,
            Effect.repeat({
              schedule: Schedule.spaced("20 millis"),
              until: ([row]) => row?.waiting === 2,
            }),
            Effect.timeoutOrElse({
              duration: "5 seconds",
              orElse: () =>
                Effect.die(
                  new Error(
                    "The acceptances did not wait for the Workspace write order."
                  )
                ),
            })
          );

        yield* releaseWorkspace.open;
        yield* Fiber.join(workspaceHolder);
        yield* Fiber.join(acceptances);

        const members = yield* database.drizzle
          .select()
          .from(workspaceMembersTable)
          .where(eq(workspaceMembersTable.workspaceId, workspace.id))
          .execute();

        const claimedMember = members.find(
          (member) => member.id === importedWorkspaceMember.id
        );

        expect(claimedMember?.status).toBe("active");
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
      ),
    { timeout: 15_000 }
  );
});
