import { describe, expect, it } from "@effect/vitest";
import {
  Database,
  workspaceInvitationsTable,
  workspaceMemberLinksTable,
  workspaceMembersTable,
} from "@recount/db";
import type { User } from "@recount/domain/identity";
import {
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
  SendWorkspaceInvitationCommand,
  ResendWorkspaceInvitationCommand,
  RevokeWorkspaceInvitationCommand,
} from "@recount/domain/workspace-invitation";
import type { UserId } from "@recount/kernel";
import {
  EmailAddress,
  generateUuid,
  UserActor,
  WorkspaceInvitationId,
  Transaction,
} from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { eq } from "drizzle-orm";
import { Cause, DateTime, Effect, Exit, Layer, Ref, Schema } from "effect";

import { seedUser } from "../../seed/user.ts";
import {
  seedInactiveWorkspaceMember,
  seedUserWithWorkspaceMember,
} from "../../seed/workspace-member.ts";
import type { SeededWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { WorkspaceInvitationRecipientRepository } from "../../src/capabilities/workspace-invitation/adapters.ts";
import {
  WorkspaceInvitationManagementQueries,
  WorkspaceInvitationRecipientOperations,
  WorkspaceInvitationRecipientQueries,
} from "../../src/capabilities/workspace-invitation/index.ts";
import { selfWorkspaceMemberLookupRepositoryPgLayer } from "../../src/capabilities/workspace-member/adapters.ts";
import {
  WorkspaceMemberCreationOperations,
  WorkspaceMemberQueries,
} from "../../src/capabilities/workspace-member/index.ts";
import { WorkspaceMemberCreationRepository } from "../../src/capabilities/workspace-member/workspace-member-creation-repository.ts";
import { workspaceLookupRepositoryPgLayer } from "../../src/capabilities/workspace/adapters.ts";
import { makeUserActor } from "../fixtures/user-actor.ts";
import {
  asUser,
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
  dispatchAsWorkspaceMember,
  unexpectedMailer,
} from "../harness/runtime.ts";

// Invitations are delivered; any other mail is unexpected here.
const invitationMailer = Mailer.of({
  ...unexpectedMailer,
  sendWorkspaceInvitation: () => Effect.void,
});

const setup = Effect.fn("setup")(function* ({
  inviterRole,
}: {
  readonly inviterRole: "owner" | "admin";
}) {
  const workspace = yield* seedWorkspace();
  const otherWorkspace = yield* seedWorkspace();

  return {
    workspace,
    inviter: yield* seedUserWithWorkspaceMember({
      workspace,
      role: inviterRole,
    }),
    existingWorkspaceMember: yield* seedUserWithWorkspaceMember({
      workspace,
      role: "member",
    }),
    otherWorkspaceOwner: yield* seedUserWithWorkspaceMember({
      workspace: otherWorkspace,
      role: "owner",
    }),
    invitedUser: yield* seedUser({ fullName: "Invited Person" }),
  };
});

const newId = () => WorkspaceInvitationId.make(generateUuid());

// Each run of the returned Effect mints a new invitation id.
const invite = (by: SeededWorkspaceMember, email: EmailAddress) =>
  Effect.suspend(() =>
    dispatchAsWorkspaceMember(by)(
      SendWorkspaceInvitationCommand.make({
        workspaceInvitationId: newId(),
        email,
      })
    )
  );

const revoke = (by: SeededWorkspaceMember, id: WorkspaceInvitationId) =>
  dispatchAsWorkspaceMember(by)(
    RevokeWorkspaceInvitationCommand.make({ workspaceInvitationId: id })
  );

const resend = (by: SeededWorkspaceMember, id: WorkspaceInvitationId) =>
  dispatchAsWorkspaceMember(by)(
    ResendWorkspaceInvitationCommand.make({ workspaceInvitationId: id })
  );

const accept = (user: User, id: WorkspaceInvitationId) =>
  WorkspaceInvitationRecipientOperations.pipe(
    Effect.flatMap((workspaceInvitationRecipientOperations) =>
      workspaceInvitationRecipientOperations.acceptWorkspaceInvitation(id)
    ),
    asUser(user)
  );

const inspect = (id: WorkspaceInvitationId) =>
  WorkspaceInvitationRecipientQueries.pipe(
    Effect.flatMap((workspaceInvitationRecipientQueries) =>
      workspaceInvitationRecipientQueries.getById(id)
    ),
    Effect.provide(WorkspaceInvitationRecipientQueries.layer)
  );

const workspaceMembersFor = (userId: UserId) =>
  Database.pipe(
    Effect.flatMap((database) =>
      database.drizzle
        .select()
        .from(workspaceMembersTable)
        .where(eq(workspaceMembersTable.userId, userId))
        .execute()
    )
  );

describe("workspace invitation lifecycle", () => {
  it.effect(
    "invitation previews work without an actor and do not expose account existence",
    () =>
      Effect.gen(function* () {
        const seeded = yield* setup({ inviterRole: "owner" });

        const existingInvitation = yield* invite(
          seeded.inviter,
          seeded.invitedUser.email
        );

        const newInvitation = yield* invite(
          seeded.inviter,
          EmailAddress.make("new-recipient@example.com")
        );

        const existingPreview = yield* inspect(existingInvitation.id);
        const newPreview = yield* inspect(newInvitation.id);

        expect(existingPreview).toMatchObject({
          id: existingInvitation.id,
          email: seeded.invitedUser.email,
          workspaceName: seeded.workspace.name,
        });
        expect(newPreview).toMatchObject({
          id: newInvitation.id,
          email: "new-recipient@example.com",
          workspaceName: seeded.workspace.name,
        });
        expect(existingPreview).not.toHaveProperty("userExists");
        expect(newPreview).not.toHaveProperty("userExists");

        const workspaceMembers = yield* workspaceMembersFor(
          seeded.invitedUser.id
        );

        expect(workspaceMembers).toStrictEqual([]);
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(pgliteRuntimeTestLayer)
      )
  );

  it.effect(
    "sequential replacement and repeated acceptance leave one invitation and one Workspace Member",
    () =>
      Effect.gen(function* () {
        const seeded = yield* setup({ inviterRole: "owner" });

        const database = yield* Database;

        const invitationRequest = invite(
          seeded.inviter,
          seeded.invitedUser.email
        );

        yield* invitationRequest;
        const invitation = yield* invitationRequest;

        const invitations = yield* database.drizzle
          .select()
          .from(workspaceInvitationsTable)
          .execute();

        const pending = invitations.filter((row) => row.status === "pending");

        expect(pending).toHaveLength(1);
        expect(pending[0]?.id).toBe(invitation.id);

        const acceptanceRequest = accept(seeded.invitedUser, invitation.id);

        yield* acceptanceRequest;
        yield* acceptanceRequest;

        const workspaceMembers = yield* workspaceMembersFor(
          seeded.invitedUser.id
        );

        expect(workspaceMembers).toHaveLength(1);
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(pgliteRuntimeTestLayer)
      )
  );

  it.effect(
    "accepting an invitation to an Inactive Workspace Member's email claims that Workspace Member",
    () =>
      Effect.gen(function* () {
        const seeded = yield* setup({ inviterRole: "admin" });

        const database = yield* Database;

        const inactiveWorkspaceMember = yield* seedInactiveWorkspaceMember({
          workspace: seeded.workspace,
          email: seeded.invitedUser.email,
          username: "Inactive Person",
        });

        const invitation = yield* invite(
          seeded.inviter,
          seeded.invitedUser.email
        );

        expect(invitation.inactiveWorkspaceMemberId).toBe(
          inactiveWorkspaceMember.id
        );

        yield* accept(seeded.invitedUser, invitation.id);

        const workspaceMembers = yield* workspaceMembersFor(
          seeded.invitedUser.id
        );

        expect(workspaceMembers).toHaveLength(1);
        expect(workspaceMembers[0]).toMatchObject({
          id: inactiveWorkspaceMember.id,
          status: "active",
          role: "member",
          username: inactiveWorkspaceMember.username,
        });

        const allWorkspaceMembers = yield* database.drizzle
          .select()
          .from(workspaceMembersTable)
          .where(eq(workspaceMembersTable.workspaceId, seeded.workspace.id))
          .execute();

        expect(allWorkspaceMembers).toHaveLength(3);
        expect(
          (yield* invite(seeded.inviter, seeded.invitedUser.email).pipe(
            Effect.flip
          ))._tag
        ).toBe("workspace-invitation/WorkspaceInvitationAlreadyMemberError");
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(pgliteRuntimeTestLayer)
      )
  );

  it.effect(
    "an invitation sent before the Inactive Workspace Member existed admits a new Workspace Member",
    () =>
      Effect.gen(function* () {
        const seeded = yield* setup({ inviterRole: "admin" });

        const invitation = yield* invite(
          seeded.inviter,
          seeded.invitedUser.email
        );

        const inactiveWorkspaceMember = yield* seedInactiveWorkspaceMember({
          workspace: seeded.workspace,
          email: seeded.invitedUser.email,
          username: "Inactive Person",
        });

        yield* accept(seeded.invitedUser, invitation.id);

        const workspaceMembers = yield* workspaceMembersFor(
          seeded.invitedUser.id
        );

        expect(workspaceMembers).toHaveLength(1);
        expect(workspaceMembers[0]?.id).not.toBe(inactiveWorkspaceMember.id);
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(pgliteRuntimeTestLayer)
      )
  );

  it.effect("lists every link email of an Inactive Workspace Member once", () =>
    Effect.gen(function* () {
      const seeded = yield* setup({ inviterRole: "admin" });

      const database = yield* Database;
      const transaction = yield* Transaction;

      const inactiveWorkspaceMember = yield* seedInactiveWorkspaceMember({
        workspace: seeded.workspace,
        email: "b@example.com",
        username: "Inactive Person",
      });

      yield* transaction.withTransaction(seeded.workspace.id)(
        database.drizzle
          .insert(workspaceMemberLinksTable)
          .values({
            workspaceId: seeded.workspace.id,
            workspaceMemberId: inactiveWorkspaceMember.id,
            provider: "harvest",
            externalScopeId: "harvest",
            externalPersonId: generateUuid(),
            email: EmailAddress.make("a@example.com"),
          })
          .execute()
      );

      yield* transaction.withTransaction(seeded.workspace.id)(
        database.drizzle
          .insert(workspaceMemberLinksTable)
          .values({
            workspaceId: seeded.workspace.id,
            workspaceMemberId: inactiveWorkspaceMember.id,
            provider: "toggl",
            externalScopeId: "toggl-workspace",
            externalPersonId: generateUuid(),
            email: EmailAddress.make("a@example.com"),
          })
          .execute()
      );

      const workspaceMembers = yield* WorkspaceMemberQueries.pipe(
        Effect.flatMap((workspaceMemberQueries) => workspaceMemberQueries.list),
        asWorkspaceMember(seeded.inviter)
      );

      expect(
        workspaceMembers.find(
          (workspaceMember) => workspaceMember.id === inactiveWorkspaceMember.id
        )
      ).toMatchObject({ emails: ["a@example.com", "b@example.com"] });
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "an Active Workspace Member is found first when an Inactive Workspace Member's link holds the same email",
    () =>
      Effect.gen(function* () {
        const seeded = yield* setup({ inviterRole: "admin" });

        yield* seedInactiveWorkspaceMember({
          workspace: seeded.workspace,
          email: seeded.existingWorkspaceMember.user.email,
          username: "Inactive Person",
        });

        expect(
          (yield* invite(
            seeded.inviter,
            seeded.existingWorkspaceMember.user.email
          ).pipe(Effect.flip))._tag
        ).toBe("workspace-invitation/WorkspaceInvitationAlreadyMemberError");
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(pgliteRuntimeTestLayer)
      )
  );

  it.effect(
    "Admins can invite and email-delivery failure does not discard the committed invitation",
    () =>
      Effect.gen(function* () {
        const seeded = yield* setup({ inviterRole: "admin" });

        const database = yield* Database;
        const deliveryAttempts = yield* Ref.make(0);

        const invitation = yield* invite(
          seeded.inviter,
          seeded.invitedUser.email
        ).pipe(
          Effect.provideService(
            Mailer,
            Mailer.of({
              ...invitationMailer,
              sendWorkspaceInvitation: () =>
                Ref.update(deliveryAttempts, (count) => count + 1).pipe(
                  Effect.andThen(
                    Effect.die(new Error("Email delivery unavailable"))
                  )
                ),
            })
          )
        );

        const attempts = yield* Ref.get(deliveryAttempts);
        expect(attempts).toBe(1);

        const stored = yield* database.drizzle
          .select()
          .from(workspaceInvitationsTable)
          .where(eq(workspaceInvitationsTable.id, invitation.id))
          .execute();

        expect(stored[0]?.status).toBe("pending");
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(pgliteRuntimeTestLayer)
      )
  );

  it.effect(
    "re-invitation replaces the link; acceptance is session-authorized and safely repeatable",
    () =>
      Effect.gen(function* () {
        const seeded = yield* setup({ inviterRole: "owner" });

        const database = yield* Database;
        const transaction = yield* Transaction;

        const invitationRequest = Effect.gen(function* () {
          const email = yield* Schema.decodeEffect(EmailAddress)(
            `  ${seeded.invitedUser.email}  `
          );

          return yield* invite(seeded.inviter, email);
        });

        const oldInvitation = yield* invitationRequest;
        const replacement = yield* invitationRequest;
        expect(replacement.id).not.toBe(oldInvitation.id);
        expect(replacement.email).toBe(seeded.invitedUser.email);

        const inspection = yield* inspect(replacement.id);

        expect(inspection.workspaceName).toBe(seeded.workspace.name);
        expect(inspection.expiresAt.epochMilliseconds).toBeGreaterThan(
          (yield* DateTime.now).epochMilliseconds
        );

        const beforeAcceptance = yield* workspaceMembersFor(
          seeded.invitedUser.id
        );

        expect(beforeAcceptance).toStrictEqual([]);
        expect(
          replacement.expiresAt.epochMilliseconds -
            (yield* DateTime.now).epochMilliseconds
        ).toBeCloseTo(7 * 24 * 60 * 60 * 1000, -3);

        const acceptInvitation = (id: WorkspaceInvitationId) =>
          accept(seeded.invitedUser, id);

        expect(
          (yield* acceptInvitation(oldInvitation.id).pipe(Effect.flip))._tag
        ).toBe("workspace-invitation/WorkspaceInvitationNotPendingError");
        const accepted = yield* acceptInvitation(replacement.id);
        expect(accepted).toStrictEqual(seeded.workspace);
        yield* transaction.withTransaction(seeded.workspace.id)(
          database.drizzle
            .update(workspaceInvitationsTable)
            .set({ expiresAt: new Date(0) })
            .where(eq(workspaceInvitationsTable.id, replacement.id))
            .execute()
        );
        const replacementAccepted = yield* acceptInvitation(replacement.id);
        expect(replacementAccepted).toStrictEqual(accepted);

        const workspaceMembers = yield* workspaceMembersFor(
          seeded.invitedUser.id
        );

        expect(workspaceMembers).toHaveLength(1);
        expect(workspaceMembers[0]).toMatchObject({
          workspaceId: seeded.workspace.id,
          role: "member",
          username: "Invited",
        });

        const stored = yield* database.drizzle
          .select()
          .from(workspaceInvitationsTable)
          .execute();

        expect(stored.find((row) => row.id === oldInvitation.id)?.status).toBe(
          "revoked"
        );
        expect(stored.find((row) => row.id === replacement.id)?.status).toBe(
          "accepted"
        );
        expect((yield* invitationRequest.pipe(Effect.flip))._tag).toBe(
          "workspace-invitation/WorkspaceInvitationAlreadyMemberError"
        );
        yield* transaction.withTransaction(seeded.workspace.id)(
          database.drizzle
            .delete(workspaceMembersTable)
            .where(eq(workspaceMembersTable.userId, seeded.invitedUser.id))
            .execute()
        );

        const acceptError = yield* acceptInvitation(replacement.id).pipe(
          Effect.flip
        );

        expect(acceptError).toMatchObject(
          new WorkspaceInvitationNotPendingError({
            workspaceInvitationId: replacement.id,
            status: "accepted",
          })
        );
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(pgliteRuntimeTestLayer)
      )
  );

  it.effect(
    "Members cannot manage or list invitations but can list Workspace Members",
    () =>
      Effect.gen(function* () {
        const seeded = yield* setup({ inviterRole: "owner" });

        const invitation = yield* invite(
          seeded.inviter,
          seeded.invitedUser.email
        );

        const revokeError = yield* revoke(
          seeded.existingWorkspaceMember,
          invitation.id
        ).pipe(Effect.flip);

        const resendError = yield* resend(
          seeded.existingWorkspaceMember,
          invitation.id
        ).pipe(Effect.flip);

        const inviteError = yield* invite(
          seeded.existingWorkspaceMember,
          seeded.invitedUser.email
        ).pipe(Effect.flip);

        expect(revokeError._tag).toBe("authorization/AuthorizationError");
        expect(resendError._tag).toBe("authorization/AuthorizationError");
        expect(inviteError._tag).toBe("authorization/AuthorizationError");

        const listPendingInvitations =
          WorkspaceInvitationManagementQueries.pipe(
            Effect.flatMap(
              (workspaceInvitationManagementQueries) =>
                workspaceInvitationManagementQueries.listPending
            )
          );

        const listError = yield* listPendingInvitations.pipe(
          asWorkspaceMember(seeded.existingWorkspaceMember),
          Effect.flip
        );

        expect(listError._tag).toBe("authorization/AuthorizationError");

        const otherWorkspacePending = yield* listPendingInvitations.pipe(
          asWorkspaceMember(seeded.otherWorkspaceOwner)
        );

        expect(otherWorkspacePending).toStrictEqual([]);

        const workspaceMembers = yield* WorkspaceMemberQueries.pipe(
          Effect.flatMap(
            (workspaceMemberQueries) => workspaceMemberQueries.list
          ),
          asWorkspaceMember(seeded.existingWorkspaceMember)
        );

        expect(
          workspaceMembers
            .map((workspaceMember) => workspaceMember.id)
            .toSorted()
        ).toStrictEqual(
          [
            seeded.inviter.activeWorkspaceMember.id,
            seeded.existingWorkspaceMember.activeWorkspaceMember.id,
          ].toSorted()
        );
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(pgliteRuntimeTestLayer)
      )
  );

  it.effect("another Workspace cannot resend or revoke an invitation", () =>
    Effect.gen(function* () {
      const seeded = yield* setup({ inviterRole: "owner" });

      const invitation = yield* invite(
        seeded.inviter,
        seeded.invitedUser.email
      );

      for (const request of [resend, revoke]) {
        const error = yield* request(
          seeded.otherWorkspaceOwner,
          invitation.id
        ).pipe(Effect.flip);

        expect(error._tag).toBe(
          "workspace-invitation/WorkspaceInvitationNotFoundError"
        );
      }
    }).pipe(
      Effect.provideService(Mailer, invitationMailer),
      Effect.provide(pgliteRuntimeTestLayer)
    )
  );

  it.effect(
    "inspection is unrestricted while acceptance requires a verified matching email",
    () =>
      Effect.gen(function* () {
        const seeded = yield* setup({ inviterRole: "owner" });
        const unverifiedInvitedUser = yield* seedUser({ emailVerified: false });

        const invitation = yield* invite(
          seeded.inviter,
          unverifiedInvitedUser.email
        );

        // The invited email without verification, then a verified other email.
        for (const user of [unverifiedInvitedUser, seeded.inviter.user]) {
          expect((yield* inspect(invitation.id)).id).toBe(invitation.id);

          const error = yield* accept(user, invitation.id).pipe(Effect.flip);

          expect(error._tag).toBe("authorization/AuthorizationError");
        }

        const workspaceMembers = yield* workspaceMembersFor(
          unverifiedInvitedUser.id
        );

        expect(workspaceMembers).toStrictEqual([]);
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(pgliteRuntimeTestLayer)
      )
  );

  it.effect(
    "resending an expired invitation keeps its link, restarts its seven days and emails it again",
    () =>
      Effect.gen(function* () {
        const seeded = yield* setup({ inviterRole: "admin" });

        const database = yield* Database;
        const transaction = yield* Transaction;

        const deliveries = yield* Ref.make<
          ReadonlyArray<WorkspaceInvitationId>
        >([]);

        const recordingMailer = Mailer.of({
          ...invitationMailer,
          sendWorkspaceInvitation: ({ invitationId }) =>
            Ref.update(deliveries, (sent) => [...sent, invitationId]),
        });

        const invitation = yield* invite(
          seeded.inviter,
          seeded.invitedUser.email
        ).pipe(Effect.provideService(Mailer, recordingMailer));

        yield* transaction.withTransaction(seeded.workspace.id)(
          database.drizzle
            .update(workspaceInvitationsTable)
            .set({ expiresAt: new Date(0) })
            .where(eq(workspaceInvitationsTable.id, invitation.id))
            .execute()
        );

        yield* resend(seeded.inviter, invitation.id).pipe(
          Effect.provideService(Mailer, recordingMailer)
        );

        const delivered = yield* Ref.get(deliveries);

        expect(delivered).toStrictEqual([invitation.id, invitation.id]);

        const inspection = yield* inspect(invitation.id);

        expect(inspection.status).toBe("pending");
        expect(
          inspection.expiresAt.epochMilliseconds -
            (yield* DateTime.now).epochMilliseconds
        ).toBeCloseTo(7 * 24 * 60 * 60 * 1000, -3);

        yield* accept(seeded.invitedUser, invitation.id);

        const resendError = yield* resend(seeded.inviter, invitation.id).pipe(
          Effect.flip
        );

        expect(resendError).toMatchObject(
          new WorkspaceInvitationNotPendingError({
            workspaceInvitationId: invitation.id,
            status: "accepted",
          })
        );
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(pgliteRuntimeTestLayer)
      )
  );

  it.effect(
    "expired invitations stay visible but expired and revoked links cannot create a Workspace Member",
    () =>
      Effect.gen(function* () {
        const seeded = yield* setup({ inviterRole: "owner" });

        const database = yield* Database;
        const transaction = yield* Transaction;

        const invitation = yield* invite(
          seeded.inviter,
          seeded.invitedUser.email
        );

        yield* transaction.withTransaction(seeded.workspace.id)(
          database.drizzle
            .update(workspaceInvitationsTable)
            .set({ expiresAt: new Date(0) })
            .where(eq(workspaceInvitationsTable.id, invitation.id))
            .execute()
        );

        const visible = yield* WorkspaceInvitationManagementQueries.pipe(
          Effect.flatMap(
            (workspaceInvitationManagementQueries) =>
              workspaceInvitationManagementQueries.listPending
          ),
          asWorkspaceMember(seeded.inviter)
        );

        expect(visible).toHaveLength(1);
        expect(visible[0]?.expiresAt.epochMilliseconds).toBe(0);

        const acceptanceRequest = accept(seeded.invitedUser, invitation.id);

        expect((yield* acceptanceRequest.pipe(Effect.flip))._tag).toBe(
          "workspace-invitation/WorkspaceInvitationExpiredError"
        );
        yield* revoke(seeded.inviter, invitation.id);
        const acceptanceError = yield* acceptanceRequest.pipe(Effect.flip);
        expect(acceptanceError).toMatchObject(
          new WorkspaceInvitationNotPendingError({
            workspaceInvitationId: invitation.id,
            status: "revoked",
          })
        );

        const workspaceMembers = yield* workspaceMembersFor(
          seeded.invitedUser.id
        );

        expect(workspaceMembers).toStrictEqual([]);
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(pgliteRuntimeTestLayer)
      )
  );

  it.effect(
    "missing invitations report NotFound for inspection, acceptance, resending, and revocation",
    () => {
      const id = newId();

      return Effect.gen(function* () {
        const seeded = yield* setup({ inviterRole: "owner" });

        const requestErrors = yield* Effect.all([
          inspect(id).pipe(Effect.flip),
          accept(seeded.invitedUser, id).pipe(Effect.flip),
          resend(seeded.inviter, id).pipe(Effect.flip),
          revoke(seeded.inviter, id).pipe(Effect.flip),
        ]);

        for (const requestError of requestErrors) {
          expect(requestError).toMatchObject(
            new WorkspaceInvitationNotFoundError({ workspaceInvitationId: id })
          );
        }
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(pgliteRuntimeTestLayer)
      );
    }
  );

  it.effect(
    "a failure after Workspace Member creation rolls back both the Workspace Member and acceptance",
    () =>
      Effect.gen(function* () {
        const seeded = yield* setup({ inviterRole: "owner" });

        const database = yield* Database;

        const invitation = yield* invite(
          seeded.inviter,
          seeded.invitedUser.email
        );

        const defect = new Error("acceptance write failed");

        const failingRepositoryLayer = Layer.effect(
          WorkspaceInvitationRecipientRepository,
          Effect.gen(function* () {
            const workspaceInvitationRecipientRepository =
              yield* WorkspaceInvitationRecipientRepository;

            return WorkspaceInvitationRecipientRepository.of({
              ...workspaceInvitationRecipientRepository,
              update: () => Effect.die(defect),
            });
          })
        ).pipe(Layer.provide(WorkspaceInvitationRecipientRepository.layer));

        // Substitutes one repository, so the operations are assembled here.
        const failingOperations =
          WorkspaceInvitationRecipientOperations.layer.pipe(
            Layer.provide(failingRepositoryLayer),
            Layer.provide(
              WorkspaceMemberCreationOperations.layer.pipe(
                Layer.provide(WorkspaceMemberCreationRepository.layer)
              )
            ),
            Layer.provide(selfWorkspaceMemberLookupRepositoryPgLayer),
            Layer.provide(workspaceLookupRepositoryPgLayer)
          );

        const exit = yield* WorkspaceInvitationRecipientOperations.pipe(
          Effect.flatMap((workspaceInvitationRecipientOperations) =>
            workspaceInvitationRecipientOperations.acceptWorkspaceInvitation(
              invitation.id
            )
          ),
          Effect.provide(failingOperations),
          Effect.provideService(UserActor, makeUserActor(seeded.invitedUser)),
          Effect.exit
        );

        expect(Exit.isFailure(exit)).toBe(true);

        if (Exit.isFailure(exit)) {
          expect(Cause.hasDies(exit.cause)).toBe(true);
          expect(Cause.squash(exit.cause)).toBe(defect);
        }

        const workspaceMembers = yield* workspaceMembersFor(
          seeded.invitedUser.id
        );

        expect(workspaceMembers).toStrictEqual([]);

        const stored = yield* database.drizzle
          .select()
          .from(workspaceInvitationsTable)
          .where(eq(workspaceInvitationsTable.id, invitation.id))
          .execute();

        expect(stored[0]?.status).toBe("pending");
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(pgliteRuntimeTestLayer)
      )
  );

  it.effect(
    "names the inviting Workspace Member's User in the invitation mail",
    () =>
      Effect.gen(function* () {
        const seeded = yield* setup({ inviterRole: "admin" });

        const inviterNames = yield* Ref.make<ReadonlyArray<string>>([]);

        yield* invite(seeded.inviter, seeded.invitedUser.email).pipe(
          Effect.provideService(
            Mailer,
            Mailer.of({
              ...invitationMailer,
              sendWorkspaceInvitation: ({ inviterName }) =>
                Ref.update(inviterNames, (names) => [...names, inviterName]),
            })
          )
        );

        expect(yield* Ref.get(inviterNames)).toStrictEqual([
          seeded.inviter.user.fullName,
        ]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
