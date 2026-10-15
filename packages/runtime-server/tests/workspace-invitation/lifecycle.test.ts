import { expect, it } from "@effect/vitest";
import {
  Database,
  usersTable,
  workspaceInvitationsTable,
  workspaceMembersTable,
} from "@recount/db";
import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import {
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
} from "@recount/domain/workspace-invitation";
import type { UserId } from "@recount/kernel";
import {
  EmailAddress,
  generateUUID,
  UserActor,
  WorkspaceActor,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { eq } from "drizzle-orm";
import { Cause, DateTime, Effect, Exit, Layer, Schema } from "effect";

import {
  WorkspaceInvitationRepository,
  WorkspaceInvitationRecipientRepository,
} from "../../src/capabilities/workspace-invitation/adapters.ts";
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
import {
  makeUserActorFixture,
  makeUserFixture,
  makeWorkspaceFixture,
  makeWorkspaceMemberFixture,
} from "../fixtures/workspace.ts";
import type { WorkspaceMemberFixture } from "../fixtures/workspace.ts";
import { makeRuntimeTestHarness } from "../harness/runtime.ts";

const workspaceMemberCreationOperationsLayer =
  WorkspaceMemberCreationOperations.layer.pipe(
    Layer.provide(WorkspaceMemberCreationRepository.layer)
  );

const deliveryLayer = Layer.succeed(
  Mailer,
  Mailer.of({
    sendSignInOtp: () => Effect.die(new Error("Unexpected sign-in OTP")),
    sendEmailVerificationOtp: () =>
      Effect.die(new Error("Unexpected verification OTP")),
    sendPasswordResetOtp: () =>
      Effect.die(new Error("Unexpected password reset OTP")),
    sendWorkspaceInvitation: () => Effect.void,
  })
);

const managementOperationsLayer = (delivery = deliveryLayer) =>
  WorkspaceInvitationManagementOperations.layer.pipe(
    Layer.provide(WorkspaceInvitationRepository.layer),
    Layer.provide(WorkspaceLookupRepositoryPgLayer),
    Layer.provide(WorkspaceMemberLookupRepositoryPgLayer),
    Layer.provide(delivery)
  );

const makeRecipientOperationsLayer = (
  repository = WorkspaceInvitationRecipientRepository.layer
) =>
  WorkspaceInvitationRecipientOperations.layer.pipe(
    Layer.provide(repository),
    Layer.provide(workspaceMemberCreationOperationsLayer),
    Layer.provide(WorkspaceMemberLookupRepositoryPgLayer),
    Layer.provide(WorkspaceLookupRepositoryPgLayer)
  );

const recipientOperationsLayer = makeRecipientOperationsLayer();

function setup({
  inviterRole = "owner",
  delivery = deliveryLayer,
}: {
  readonly inviterRole?: "owner" | "admin";
  readonly delivery?: Layer.Layer<Mailer>;
} = {}) {
  const workspace = makeWorkspaceFixture();
  const otherWorkspace = makeWorkspaceFixture();

  const inviter = makeWorkspaceMemberFixture({
    workspace,
    user: makeUserFixture(),
    role: inviterRole,
  });

  const member = makeWorkspaceMemberFixture({
    workspace,
    user: makeUserFixture(),
  });

  const otherOwner = makeWorkspaceMemberFixture({
    workspace: otherWorkspace,
    user: makeUserFixture(),
    role: "owner",
  });

  const recipient = makeUserFixture({ fullName: "Invited Person" });

  const harness = makeRuntimeTestHarness({
    database: pgliteDatabaseLayer,
    workspaces: [
      { workspace, members: [inviter, member] },
      { workspace: otherWorkspace, members: [otherOwner] },
    ],
    services: managementOperationsLayer(delivery),
  });

  const layer = Layer.effectDiscard(
    Effect.gen(function* () {
      const database = yield* Database;
      yield* database.drizzle
        .insert(usersTable)
        .values({ ...recipient, emailVerified: true })
        .execute();
    })
  ).pipe(Layer.provideMerge(harness.layer));

  const asMember =
    (actingMember: WorkspaceMemberFixture) =>
    <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      effect.pipe(
        harness.as(actingMember),
        Effect.provideService(
          UserActor,
          makeUserActorFixture(actingMember.user)
        )
      );

  const asRecipient = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(
      Effect.provide(recipientOperationsLayer),
      Effect.provideService(UserActor, makeUserActorFixture(recipient))
    );

  return {
    workspace,
    inviter,
    member,
    otherOwner,
    recipient,
    asMember,
    asRecipient,
    layer,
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

it.effect(
  "invitation previews work without an actor and do not expose account existence",
  () => {
    const fixture = setup();

    return Effect.gen(function* () {
      const existingInvitation = yield* invite(
        EmailAddress.make(fixture.recipient.email)
      ).pipe(fixture.asMember(fixture.inviter));

      const newInvitation = yield* invite(
        EmailAddress.make("new-recipient@example.com")
      ).pipe(fixture.asMember(fixture.inviter));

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
    }).pipe(Effect.provide(fixture.layer));
  }
);

it.effect(
  "sequential replacement and repeated acceptance leave one invitation and one membership",
  () => {
    const fixture = setup();

    return Effect.gen(function* () {
      const database = yield* Database;

      const invitationRequest = invite(
        EmailAddress.make(fixture.recipient.email)
      ).pipe(fixture.asMember(fixture.inviter));

      yield* invitationRequest;
      const invitation = yield* invitationRequest;

      const invitations = yield* database.drizzle
        .select()
        .from(workspaceInvitationsTable)
        .execute();

      const pending = invitations.filter((row) => row.status === "pending");

      expect(pending).toHaveLength(1);
      expect(pending[0]?.id).toBe(invitation.id);

      const acceptanceRequest = accept(invitation.id).pipe(fixture.asRecipient);

      yield* acceptanceRequest;
      yield* acceptanceRequest;

      const memberships = yield* membershipsFor(fixture.recipient.id);

      expect(memberships).toHaveLength(1);
    }).pipe(Effect.provide(fixture.layer));
  }
);

it.effect(
  "Admins can invite and email-delivery failure does not discard the committed invitation",
  () => {
    const failingMailer = Layer.succeed(
      Mailer,
      Mailer.of({
        sendSignInOtp: () => Effect.die(new Error("Unexpected sign-in OTP")),
        sendEmailVerificationOtp: () =>
          Effect.die(new Error("Unexpected verification OTP")),
        sendPasswordResetOtp: () =>
          Effect.die(new Error("Unexpected password reset OTP")),
        sendWorkspaceInvitation: () =>
          Effect.die(new Error("Email delivery unavailable")),
      })
    );

    const fixture = setup({
      inviterRole: "admin",
      delivery: failingMailer,
    });

    return Effect.gen(function* () {
      const database = yield* Database;

      const invitation = yield* invite(
        EmailAddress.make(fixture.recipient.email)
      ).pipe(fixture.asMember(fixture.inviter));

      const stored = yield* database.drizzle
        .select()
        .from(workspaceInvitationsTable)
        .where(eq(workspaceInvitationsTable.id, invitation.id))
        .execute();

      expect(stored[0]?.status).toBe("pending");
    }).pipe(Effect.provide(fixture.layer));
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
      }).pipe(fixture.asMember(fixture.inviter));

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
        accept(id).pipe(fixture.asRecipient);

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
    }).pipe(Effect.provide(fixture.layer));
  }
);

it.effect("Members can manage invitations and list memberships", () => {
  const fixture = setup();

  return Effect.gen(function* () {
    const invitation = yield* invite(
      EmailAddress.make(fixture.recipient.email)
    ).pipe(fixture.asMember(fixture.inviter));

    yield* Effect.gen(function* () {
      const workspaceInvitationManagementOperations =
        yield* WorkspaceInvitationManagementOperations;

      yield* workspaceInvitationManagementOperations.revoke(invitation.id);
      yield* workspaceInvitationManagementOperations.invite({
        id: newId(),
        email: EmailAddress.make(fixture.recipient.email),
      });
    }).pipe(fixture.asMember(fixture.member));

    const listPendingInvitations = WorkspaceInvitationManagementQueries.pipe(
      Effect.flatMap(
        (workspaceInvitationManagementQueries) =>
          workspaceInvitationManagementQueries.listPending
      ),
      Effect.provide(WorkspaceInvitationManagementQueries.layer)
    );

    expect(
      yield* listPendingInvitations.pipe(
        Effect.provideService(WorkspaceActor, fixture.member.actor)
      )
    ).toHaveLength(1);
    expect(
      yield* listPendingInvitations.pipe(
        Effect.provideService(WorkspaceActor, fixture.otherOwner.actor)
      )
    ).toStrictEqual([]);

    const listMembers = WorkspaceMemberQueries.pipe(
      Effect.flatMap((workspaceMemberQueries) => workspaceMemberQueries.list),
      Effect.provide(WorkspaceMemberQueries.layer)
    );

    const members = yield* listMembers.pipe(
      Effect.provideService(WorkspaceActor, fixture.member.actor)
    );

    expect(members.map((member) => member.id).toSorted()).toStrictEqual(
      [
        fixture.inviter.actor.workspaceMemberId,
        fixture.member.actor.workspaceMemberId,
      ].toSorted()
    );
  }).pipe(Effect.provide(fixture.layer));
});

it.effect("another Workspace cannot revoke an invitation", () => {
  const fixture = setup();

  return Effect.gen(function* () {
    const invitation = yield* invite(
      EmailAddress.make(fixture.recipient.email)
    ).pipe(fixture.asMember(fixture.inviter));

    const error = yield* revoke(invitation.id).pipe(
      fixture.asMember(fixture.otherOwner),
      Effect.flip
    );

    expect(error._tag).toBe(
      "workspace-invitation/WorkspaceInvitationNotFoundError"
    );
  }).pipe(Effect.provide(fixture.layer));
});

it.effect(
  "inspection is unrestricted while acceptance requires a verified matching email",
  () => {
    const fixture = setup();

    return Effect.gen(function* () {
      const database = yield* Database;

      const invitation = yield* invite(
        EmailAddress.make(fixture.recipient.email)
      ).pipe(fixture.asMember(fixture.inviter));

      for (const user of [fixture.recipient, fixture.inviter.user]) {
        yield* database.drizzle
          .update(usersTable)
          .set({ emailVerified: user !== fixture.recipient })
          .where(eq(usersTable.id, user.id))
          .execute();

        const inspection = yield* inspect(invitation.id);

        expect(inspection.id).toBe(invitation.id);

        const error = yield* accept(invitation.id).pipe(
          Effect.provide(recipientOperationsLayer),
          Effect.provideService(
            UserActor,
            makeUserActorFixture(user, {
              emailVerified: user !== fixture.recipient,
            })
          ),
          Effect.flip
        );

        expect(error._tag).toBe("authorization/AuthorizationError");
      }

      const members = yield* membershipsFor(fixture.recipient.id);

      expect(members).toStrictEqual([]);
    }).pipe(Effect.provide(fixture.layer));
  }
);

it.effect(
  "expired invitations stay visible but expired and revoked links cannot create membership",
  () => {
    const fixture = setup();

    return Effect.gen(function* () {
      const database = yield* Database;

      const invitation = yield* invite(
        EmailAddress.make(fixture.recipient.email)
      ).pipe(fixture.asMember(fixture.inviter));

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
        Effect.provide(WorkspaceInvitationManagementQueries.layer),
        Effect.provideService(WorkspaceActor, fixture.inviter.actor)
      );

      expect(visible).toHaveLength(1);
      expect(visible[0]?.expiresAt.epochMilliseconds).toBe(0);

      const acceptanceRequest = accept(invitation.id).pipe(fixture.asRecipient);

      expect((yield* acceptanceRequest.pipe(Effect.flip))._tag).toBe(
        "workspace-invitation/WorkspaceInvitationExpiredError"
      );
      yield* revoke(invitation.id).pipe(fixture.asMember(fixture.inviter));
      expect(yield* acceptanceRequest.pipe(Effect.flip)).toMatchObject(
        new WorkspaceInvitationNotPendingError({
          invitationId: invitation.id,
          status: "revoked",
        })
      );

      const members = yield* membershipsFor(fixture.recipient.id);

      expect(members).toStrictEqual([]);
    }).pipe(Effect.provide(fixture.layer));
  }
);

it.effect(
  "missing invitations report NotFound for inspection, acceptance, and revocation",
  () => {
    const fixture = setup();
    const id = newId();

    return Effect.gen(function* () {
      const inspectionRequest = inspect(id);

      const acceptanceRequest = accept(id).pipe(fixture.asRecipient);

      const revocationRequest = revoke(id).pipe(
        fixture.asMember(fixture.inviter)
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
    }).pipe(Effect.provide(fixture.layer));
  }
);

it.effect(
  "a failure after membership creation rolls back both membership and acceptance",
  () => {
    const fixture = setup();

    return Effect.gen(function* () {
      const database = yield* Database;

      const invitation = yield* invite(
        EmailAddress.make(fixture.recipient.email)
      ).pipe(fixture.asMember(fixture.inviter));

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

      const failingOperations = makeRecipientOperationsLayer(failingRepository);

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
    }).pipe(Effect.provide(fixture.layer));
  }
);
