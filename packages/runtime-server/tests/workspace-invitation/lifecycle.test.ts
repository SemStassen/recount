import { describe, expect, it } from "@effect/vitest";
import {
  Database,
  usersTable,
  workspaceInvitationsTable,
  workspaceMembersTable,
} from "@recount/db";
import {
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
} from "@recount/domain/workspace-invitation";
import type { UserId } from "@recount/kernel";
import {
  EmailAddress,
  generateUUID,
  UserActor,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { eq } from "drizzle-orm";
import { Cause, DateTime, Effect, Exit, Layer, Ref, Schema } from "effect";

import { WorkspaceInvitationRecipientRepository } from "../../src/capabilities/workspace-invitation/adapters.ts";
import {
  WorkspaceInvitationManagementOperations,
  WorkspaceInvitationRecipientOperations,
  WorkspaceInvitationManagementQueries,
  WorkspaceInvitationRecipientQueries,
} from "../../src/capabilities/workspace-invitation/index.ts";
import { WorkspaceMemberLookupRepositoryPgLayer } from "../../src/capabilities/workspace-member/adapters.ts";
import {
  WorkspaceMemberCreationOperations,
  WorkspaceMemberQueries,
} from "../../src/capabilities/workspace-member/index.ts";
import { WorkspaceMemberCreationRepository } from "../../src/capabilities/workspace-member/workspace-member-creation-repository.ts";
import { WorkspaceLookupRepositoryPgLayer } from "../../src/capabilities/workspace/adapters.ts";
import { makeUserActorFixture, makeUserFixture } from "../fixtures/user.ts";
import { makeWorkspaceMemberFixture } from "../fixtures/workspace-member.ts";
import { makeWorkspaceFixture } from "../fixtures/workspace.ts";
import { Given, makeRuntimeTestHarness } from "../harness/runtime.ts";

// Invitations are delivered; any other mail is unexpected here.
const invitationMailer = Mailer.of({
  sendSignInOtp: () => Effect.die(new Error("Unexpected sign-in OTP")),
  sendEmailVerificationOtp: () =>
    Effect.die(new Error("Unexpected verification OTP")),
  sendPasswordResetOtp: () =>
    Effect.die(new Error("Unexpected password reset OTP")),
  sendWorkspaceInvitation: () => Effect.void,
});

function setup({
  inviterRole = "owner",
}: {
  readonly inviterRole?: "owner" | "admin";
} = {}) {
  const workspace = makeWorkspaceFixture();
  const otherWorkspace = makeWorkspaceFixture();

  const inviterUser = makeUserFixture({ fullName: "Inviter" });
  const memberUser = makeUserFixture({ fullName: "Member" });
  const otherOwnerUser = makeUserFixture({ fullName: "Other owner" });
  const recipient = makeUserFixture({ fullName: "Invited Person" });

  const inviter = makeWorkspaceMemberFixture({
    user: inviterUser,
    role: inviterRole,
  });

  const member = makeWorkspaceMemberFixture({ user: memberUser });

  const otherOwner = makeWorkspaceMemberFixture({
    user: otherOwnerUser,
    role: "owner",
  });

  const harness = makeRuntimeTestHarness({
    given: [
      Given.Workspace({ workspace }),
      Given.Workspace({ workspace: otherWorkspace }),
      Given.User({ user: inviterUser }),
      Given.User({ user: memberUser }),
      Given.User({ user: otherOwnerUser }),
      Given.User({ user: recipient }),
      Given.WorkspaceMember({ workspace, member: inviter }),
      Given.WorkspaceMember({ workspace, member }),
      Given.WorkspaceMember({ workspace: otherWorkspace, member: otherOwner }),
    ],
  });

  return {
    workspace,
    inviterUser,
    inviter,
    member,
    otherOwner,
    recipient,
    harness,
  };
}

const newId = () => WorkspaceInvitationId.make(generateUUID());

const invite = (email: EmailAddress) =>
  WorkspaceInvitationManagementOperations.pipe(
    Effect.flatMap((workspaceInvitationManagementOperations) =>
      workspaceInvitationManagementOperations.invite({ id: newId(), email })
    )
  );

const revoke = (id: WorkspaceInvitationId) =>
  WorkspaceInvitationManagementOperations.pipe(
    Effect.flatMap((workspaceInvitationManagementOperations) =>
      workspaceInvitationManagementOperations.revoke(id)
    )
  );

const accept = (id: WorkspaceInvitationId) =>
  WorkspaceInvitationRecipientOperations.pipe(
    Effect.flatMap((workspaceInvitationRecipientOperations) =>
      workspaceInvitationRecipientOperations.accept(id)
    )
  );

const inspect = (id: WorkspaceInvitationId) =>
  WorkspaceInvitationRecipientQueries.pipe(
    Effect.flatMap((workspaceInvitationRecipientQueries) =>
      workspaceInvitationRecipientQueries.getById(id)
    ),
    Effect.provide(WorkspaceInvitationRecipientQueries.layer)
  );

const membershipsFor = (userId: UserId) =>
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
    () => {
      const fixture = setup();

      return Effect.gen(function* () {
        const existingInvitation = yield* invite(fixture.recipient.email).pipe(
          fixture.harness.asMember(fixture.inviter)
        );

        const newInvitation = yield* invite(
          EmailAddress.make("new-recipient@example.com")
        ).pipe(fixture.harness.asMember(fixture.inviter));

        const existingPreview = yield* inspect(existingInvitation.id);
        const newPreview = yield* inspect(newInvitation.id);

        expect(existingPreview).toMatchObject({
          id: existingInvitation.id,
          email: fixture.recipient.email,
          workspaceName: fixture.workspace.name,
        });
        expect(newPreview).toMatchObject({
          id: newInvitation.id,
          email: "new-recipient@example.com",
          workspaceName: fixture.workspace.name,
        });
        expect(existingPreview).not.toHaveProperty("userExists");
        expect(newPreview).not.toHaveProperty("userExists");
        expect(yield* membershipsFor(fixture.recipient.id)).toStrictEqual([]);
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(fixture.harness.layer)
      );
    }
  );

  it.effect(
    "sequential replacement and repeated acceptance leave one invitation and one membership",
    () => {
      const fixture = setup();

      return Effect.gen(function* () {
        const database = yield* Database;

        const invitationRequest = invite(fixture.recipient.email).pipe(
          fixture.harness.asMember(fixture.inviter)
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

        const acceptanceRequest = accept(invitation.id).pipe(
          fixture.harness.asUser(fixture.recipient)
        );

        yield* acceptanceRequest;
        yield* acceptanceRequest;

        const memberships = yield* membershipsFor(fixture.recipient.id);

        expect(memberships).toHaveLength(1);
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(fixture.harness.layer)
      );
    }
  );

  it.effect(
    "Admins can invite and email-delivery failure does not discard the committed invitation",
    () => {
      const fixture = setup({ inviterRole: "admin" });

      return Effect.gen(function* () {
        const database = yield* Database;
        const deliveryAttempts = yield* Ref.make(0);

        const invitation = yield* invite(fixture.recipient.email).pipe(
          fixture.harness.asMember(fixture.inviter),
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

        expect(yield* Ref.get(deliveryAttempts)).toBe(1);

        const stored = yield* database.drizzle
          .select()
          .from(workspaceInvitationsTable)
          .where(eq(workspaceInvitationsTable.id, invitation.id))
          .execute();

        expect(stored[0]?.status).toBe("pending");
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(fixture.harness.layer)
      );
    }
  );

  it.effect(
    "re-invitation replaces the link; acceptance is session-authorized and safely repeatable",
    () => {
      const fixture = setup();

      return Effect.gen(function* () {
        const database = yield* Database;

        const invitationRequest = Effect.gen(function* () {
          const workspaceInvitationManagementOperations =
            yield* WorkspaceInvitationManagementOperations;

          return yield* workspaceInvitationManagementOperations.invite({
            id: newId(),
            email: yield* Schema.decodeEffect(EmailAddress)(
              `  ${fixture.recipient.email}  `
            ),
          });
        }).pipe(fixture.harness.asMember(fixture.inviter));

        const oldInvitation = yield* invitationRequest;
        const replacement = yield* invitationRequest;
        expect(replacement.id).not.toBe(oldInvitation.id);
        expect(replacement.email).toBe(fixture.recipient.email);

        const inspection = yield* inspect(replacement.id);

        expect(inspection.workspaceName).toBe(fixture.workspace.name);
        expect(inspection.expiresAt.epochMilliseconds).toBeGreaterThan(
          (yield* DateTime.now).epochMilliseconds
        );

        const beforeAcceptance = yield* membershipsFor(fixture.recipient.id);

        expect(beforeAcceptance).toStrictEqual([]);
        expect(
          replacement.expiresAt.epochMilliseconds -
            (yield* DateTime.now).epochMilliseconds
        ).toBeCloseTo(7 * 24 * 60 * 60 * 1000, -3);

        const acceptInvitation = (id: WorkspaceInvitationId) =>
          accept(id).pipe(fixture.harness.asUser(fixture.recipient));

        expect(
          (yield* acceptInvitation(oldInvitation.id).pipe(Effect.flip))._tag
        ).toBe("workspace-invitation/WorkspaceInvitationNotPendingError");
        const accepted = yield* acceptInvitation(replacement.id);
        expect(accepted).toStrictEqual({
          workspaceId: fixture.workspace.id,
          workspaceSlug: fixture.workspace.slug,
        });
        yield* database.drizzle
          .update(workspaceInvitationsTable)
          .set({ expiresAt: new Date(0) })
          .where(eq(workspaceInvitationsTable.id, replacement.id))
          .execute();
        expect(yield* acceptInvitation(replacement.id)).toStrictEqual(accepted);

        const memberships = yield* membershipsFor(fixture.recipient.id);

        expect(memberships).toHaveLength(1);
        expect(memberships[0]).toMatchObject({
          workspaceId: fixture.workspace.id,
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
          "workspace-invitation/AlreadyMember"
        );
        yield* database.drizzle
          .delete(workspaceMembersTable)
          .where(eq(workspaceMembersTable.userId, fixture.recipient.id))
          .execute();
        expect(
          yield* acceptInvitation(replacement.id).pipe(Effect.flip)
        ).toMatchObject(
          new WorkspaceInvitationNotPendingError({
            invitationId: replacement.id,
            status: "accepted",
          })
        );
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(fixture.harness.layer)
      );
    }
  );

  it.effect("Members can manage invitations and list memberships", () => {
    const fixture = setup();

    return Effect.gen(function* () {
      const invitation = yield* invite(fixture.recipient.email).pipe(
        fixture.harness.asMember(fixture.inviter)
      );

      yield* Effect.gen(function* () {
        const workspaceInvitationManagementOperations =
          yield* WorkspaceInvitationManagementOperations;

        yield* workspaceInvitationManagementOperations.revoke(invitation.id);
        yield* workspaceInvitationManagementOperations.invite({
          id: newId(),
          email: fixture.recipient.email,
        });
      }).pipe(fixture.harness.asMember(fixture.member));

      const listPendingInvitations = WorkspaceInvitationManagementQueries.pipe(
        Effect.flatMap(
          (workspaceInvitationManagementQueries) =>
            workspaceInvitationManagementQueries.listPending
        )
      );

      expect(
        yield* listPendingInvitations.pipe(
          fixture.harness.asMember(fixture.member)
        )
      ).toHaveLength(1);
      expect(
        yield* listPendingInvitations.pipe(
          fixture.harness.asMember(fixture.otherOwner)
        )
      ).toStrictEqual([]);

      const members = yield* WorkspaceMemberQueries.pipe(
        Effect.flatMap((workspaceMemberQueries) => workspaceMemberQueries.list),
        fixture.harness.asMember(fixture.member)
      );

      expect(members.map((member) => member.id).toSorted()).toStrictEqual(
        [fixture.inviter.id, fixture.member.id].toSorted()
      );
    }).pipe(
      Effect.provideService(Mailer, invitationMailer),
      Effect.provide(fixture.harness.layer)
    );
  });

  it.effect("another Workspace cannot revoke an invitation", () => {
    const fixture = setup();

    return Effect.gen(function* () {
      const invitation = yield* invite(fixture.recipient.email).pipe(
        fixture.harness.asMember(fixture.inviter)
      );

      const error = yield* revoke(invitation.id).pipe(
        fixture.harness.asMember(fixture.otherOwner),
        Effect.flip
      );

      expect(error._tag).toBe(
        "workspace-invitation/WorkspaceInvitationNotFoundError"
      );
    }).pipe(
      Effect.provideService(Mailer, invitationMailer),
      Effect.provide(fixture.harness.layer)
    );
  });

  it.effect(
    "inspection is unrestricted while acceptance requires a verified matching email",
    () => {
      const fixture = setup();

      return Effect.gen(function* () {
        const database = yield* Database;

        const invitation = yield* invite(fixture.recipient.email).pipe(
          fixture.harness.asMember(fixture.inviter)
        );

        for (const user of [fixture.recipient, fixture.inviterUser]) {
          yield* database.drizzle
            .update(usersTable)
            .set({ emailVerified: user !== fixture.recipient })
            .where(eq(usersTable.id, user.id))
            .execute();

          const inspection = yield* inspect(invitation.id);

          expect(inspection.id).toBe(invitation.id);

          const error = yield* accept(invitation.id).pipe(
            fixture.harness.asUser({
              ...user,
              emailVerified: user !== fixture.recipient,
            }),
            Effect.flip
          );

          expect(error._tag).toBe("authorization/AuthorizationError");
        }

        const members = yield* membershipsFor(fixture.recipient.id);

        expect(members).toStrictEqual([]);
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(fixture.harness.layer)
      );
    }
  );

  it.effect(
    "expired invitations stay visible but expired and revoked links cannot create membership",
    () => {
      const fixture = setup();

      return Effect.gen(function* () {
        const database = yield* Database;

        const invitation = yield* invite(fixture.recipient.email).pipe(
          fixture.harness.asMember(fixture.inviter)
        );

        yield* database.drizzle
          .update(workspaceInvitationsTable)
          .set({ expiresAt: new Date(0) })
          .where(eq(workspaceInvitationsTable.id, invitation.id))
          .execute();

        const visible = yield* WorkspaceInvitationManagementQueries.pipe(
          Effect.flatMap(
            (workspaceInvitationManagementQueries) =>
              workspaceInvitationManagementQueries.listPending
          ),
          fixture.harness.asMember(fixture.inviter)
        );

        expect(visible).toHaveLength(1);
        expect(visible[0]?.expiresAt.epochMilliseconds).toBe(0);

        const acceptanceRequest = accept(invitation.id).pipe(
          fixture.harness.asUser(fixture.recipient)
        );

        expect((yield* acceptanceRequest.pipe(Effect.flip))._tag).toBe(
          "workspace-invitation/WorkspaceInvitationExpiredError"
        );
        yield* revoke(invitation.id).pipe(
          fixture.harness.asMember(fixture.inviter)
        );
        expect(yield* acceptanceRequest.pipe(Effect.flip)).toMatchObject(
          new WorkspaceInvitationNotPendingError({
            invitationId: invitation.id,
            status: "revoked",
          })
        );

        const members = yield* membershipsFor(fixture.recipient.id);

        expect(members).toStrictEqual([]);
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(fixture.harness.layer)
      );
    }
  );

  it.effect(
    "missing invitations report NotFound for inspection, acceptance, and revocation",
    () => {
      const fixture = setup();
      const id = newId();

      return Effect.gen(function* () {
        const inspectionRequest = inspect(id);

        const acceptanceRequest = accept(id).pipe(
          fixture.harness.asUser(fixture.recipient)
        );

        const revocationRequest = revoke(id).pipe(
          fixture.harness.asMember(fixture.inviter)
        );

        for (const request of [
          inspectionRequest,
          acceptanceRequest,
          revocationRequest,
        ]) {
          expect(yield* request.pipe(Effect.flip)).toMatchObject(
            new WorkspaceInvitationNotFoundError({ invitationId: id })
          );
        }
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(fixture.harness.layer)
      );
    }
  );

  it.effect(
    "a failure after membership creation rolls back both membership and acceptance",
    () => {
      const fixture = setup();

      return Effect.gen(function* () {
        const database = yield* Database;

        const invitation = yield* invite(fixture.recipient.email).pipe(
          fixture.harness.asMember(fixture.inviter)
        );

        const defect = new Error("acceptance write failed");

        const failingRepository = Layer.effect(
          WorkspaceInvitationRecipientRepository,
          Effect.gen(function* () {
            const workspaceInvitationRecipientRepository =
              yield* WorkspaceInvitationRecipientRepository.make;

            return {
              ...workspaceInvitationRecipientRepository,
              update: () => Effect.die(defect),
            };
          })
        );

        // Substitutes one repository, so the operations are assembled here.
        const failingOperations =
          WorkspaceInvitationRecipientOperations.layer.pipe(
            Layer.provide(failingRepository),
            Layer.provide(
              WorkspaceMemberCreationOperations.layer.pipe(
                Layer.provide(WorkspaceMemberCreationRepository.layer)
              )
            ),
            Layer.provide(WorkspaceMemberLookupRepositoryPgLayer),
            Layer.provide(WorkspaceLookupRepositoryPgLayer)
          );

        const exit = yield* accept(invitation.id).pipe(
          Effect.provide(failingOperations),
          Effect.provideService(
            UserActor,
            makeUserActorFixture(fixture.recipient)
          ),
          Effect.exit
        );

        expect(Exit.isFailure(exit)).toBe(true);

        if (Exit.isFailure(exit)) {
          expect(Cause.hasDies(exit.cause)).toBe(true);
          expect(Cause.squash(exit.cause)).toBe(defect);
        }

        const members = yield* membershipsFor(fixture.recipient.id);

        expect(members).toStrictEqual([]);

        const stored = yield* database.drizzle
          .select()
          .from(workspaceInvitationsTable)
          .where(eq(workspaceInvitationsTable.id, invitation.id))
          .execute();

        expect(stored[0]?.status).toBe("pending");
      }).pipe(
        Effect.provideService(Mailer, invitationMailer),
        Effect.provide(fixture.harness.layer)
      );
    }
  );
});
