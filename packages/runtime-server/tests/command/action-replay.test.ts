import { describe, expect, it } from "@effect/vitest";
import { commandLogTable, Database, workspaceMembersTable } from "@recount/db";
import { untilAdvisoryLockWaiters } from "@recount/db/tests/harness/postgres";
import { makeCommandEnvelope, CommandEnvelope } from "@recount/domain/command";
import { ConnectIntegrationCommand } from "@recount/domain/integration";
import {
  RevokeWorkspaceInvitationCommand,
  SendWorkspaceInvitationCommand,
} from "@recount/domain/workspace-invitation";
import { SuspendWorkspaceMemberCommand } from "@recount/domain/workspace-member";
import {
  CommandConflictError,
  EmailAddress,
  generateUuid,
  Transaction,
  WorkspaceBusyError,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { eq, sql } from "drizzle-orm";
import {
  Cause,
  Effect,
  Exit,
  Fiber,
  Latch,
  Layer,
  Redacted,
  Ref,
} from "effect";

import { LinearApiClient } from "#capabilities/connector/adapters";
import { Encryption } from "#encryption";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  deliverAs,
  dispatchAs,
  pgliteRuntimeTestLayer,
  postgresRuntimeTestLayer,
  unexpectedMailer,
} from "../harness/runtime.ts";

const loggedCommands = Effect.fnUntraced(function* () {
  const database = yield* Database;

  return yield* database.drizzle.select().from(commandLogTable).execute();
});

const countingMailer = Effect.fnUntraced(function* () {
  const sent = yield* Ref.make(0);

  const mailer = Mailer.of({
    ...unexpectedMailer,
    sendWorkspaceInvitation: () => Ref.update(sent, (count) => count + 1),
    sendWorkspaceMemberSuspended: () => Ref.update(sent, (count) => count + 1),
  });

  return { sent, mailer };
});

const connectLinear = ConnectIntegrationCommand.make({
  credentials: {
    provider: "linear",
    secrets: { apiKey: Redacted.make("linear-token") },
  },
});

const testEncryptionLayer = Encryption.layer({
  key: Redacted.make("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="),
});

describe("an Action in the Command Log", () => {
  it.effect(
    "answers the first call with the result as the log holds it, not as apply returned it",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const linearLayer = Layer.succeed(
          LinearApiClient,
          LinearApiClient.of(() => ({
            getOrganization: Effect.succeed({ id: "linear-org-1" }),
            listActiveProjects: Effect.succeed([]),
          }))
        );

        // Its apply returns the whole Integration, which has more fields than `success`.
        const first = yield* dispatchAs(owner)(connectLinear).pipe(
          Effect.provide([linearLayer, testEncryptionLayer])
        );

        expect(first).toStrictEqual({
          id: connectLinear.integrationId,
          provider: "linear",
        });
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "answers a replay with the stored result and applies and mails nothing again",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const { sent, mailer } = yield* countingMailer();

        const envelope = makeCommandEnvelope(
          SendWorkspaceInvitationCommand.make({
            workspaceInvitationId: WorkspaceInvitationId.make(generateUuid()),
            email: EmailAddress.make("invitee@example.com"),
          })
        );

        const first = yield* deliverAs(owner)(envelope).pipe(
          Effect.provideService(Mailer, mailer)
        );

        const replay = yield* deliverAs(owner)(envelope).pipe(
          Effect.provideService(Mailer, mailer)
        );

        expect(replay).toStrictEqual(first);
        expect(yield* Ref.get(sent)).toBe(1);
        expect(yield* loggedCommands()).toHaveLength(1);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "stores the Command without its secrets and replays without preparing again",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const providerReads = yield* Ref.make(0);

        const linearLayer = Layer.succeed(
          LinearApiClient,
          LinearApiClient.of(() => ({
            getOrganization: Ref.update(
              providerReads,
              (count) => count + 1
            ).pipe(Effect.as({ id: "linear-org-1" })),
            listActiveProjects: Effect.succeed([]),
          }))
        );

        const envelope = makeCommandEnvelope(connectLinear);

        const [first, replay] = yield* Effect.all([
          deliverAs(owner)(envelope),
          deliverAs(owner)(envelope),
        ]).pipe(Effect.provide([linearLayer, testEncryptionLayer]));

        expect(replay).toStrictEqual(first);
        expect(yield* Ref.get(providerReads)).toBe(1);

        const [logged] = yield* loggedCommands();

        expect(logged).toMatchObject({
          tag: "integration/ConnectIntegration",
          command: {
            credentials: {
              provider: "linear",
              secrets: { apiKey: "<redacted>" },
            },
          },
          result: { id: first.id },
        });
        expect(JSON.stringify(logged)).not.toContain("linear-token");
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "dies instead of logging a Command whose encoding still holds a secret",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const linearLayer = Layer.succeed(
          LinearApiClient,
          LinearApiClient.of(() => ({
            getOrganization: Effect.succeed({ id: "linear-org-1" }),
            listActiveProjects: Effect.succeed([]),
          }))
        );

        // The provider's name holds this key, so redacting the key's own field leaves it in the log.
        const exit = yield* dispatchAs(owner)(
          ConnectIntegrationCommand.make({
            credentials: {
              provider: "linear",
              secrets: { apiKey: Redacted.make("line") },
            },
          })
        ).pipe(Effect.provide([linearLayer, testEncryptionLayer]), Effect.exit);

        expect(Exit.isFailure(exit) && Cause.pretty(exit.cause)).toContain(
          "would enter the Command Log"
        );
        expect(yield* loggedCommands()).toStrictEqual([]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "logs a Command whose secret only a key name of its encoding also holds",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const linearLayer = Layer.succeed(
          LinearApiClient,
          LinearApiClient.of(() => ({
            getOrganization: Effect.succeed({ id: "linear-org-1" }),
            listActiveProjects: Effect.succeed([]),
          }))
        );

        // The field name `apiKey` holds this key, and no value does.
        yield* dispatchAs(owner)(
          ConnectIntegrationCommand.make({
            credentials: {
              provider: "linear",
              secrets: { apiKey: Redacted.make("Key") },
            },
          })
        ).pipe(Effect.provide([linearLayer, testEncryptionLayer]));

        const [logged] = yield* loggedCommands();

        expect(logged).toMatchObject({
          command: {
            credentials: { secrets: { apiKey: "<redacted>" } },
          },
        });
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.live(
    "applies one of two concurrent deliveries of an Action envelope, and the other answers its result without its mail",
    () =>
      Effect.gen(function* () {
        const transaction = yield* Transaction;
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const { sent, mailer } = yield* countingMailer();
        const lockHeld = yield* Latch.make();
        const releaseLock = yield* Latch.make();

        // Both deliveries find no logged entry before the lock, so both wait for it.
        const lockHolder = yield* Effect.forkScoped(
          transaction.withTransaction(workspace.id)(
            lockHeld.open.pipe(Effect.andThen(releaseLock.await))
          )
        );

        yield* lockHeld.await;

        const envelope = makeCommandEnvelope(
          SendWorkspaceInvitationCommand.make({
            workspaceInvitationId: WorkspaceInvitationId.make(generateUuid()),
            email: EmailAddress.make("invitee@example.com"),
          })
        );

        const deliveries = yield* Effect.forkScoped(
          Effect.all([deliverAs(owner)(envelope), deliverAs(owner)(envelope)], {
            concurrency: 2,
          }).pipe(Effect.provideService(Mailer, mailer))
        );

        yield* untilAdvisoryLockWaiters(2);
        yield* releaseLock.open;
        yield* Fiber.join(lockHolder);

        const [first, second] = yield* Fiber.join(deliveries);

        expect(second).toStrictEqual(first);
        expect(yield* Ref.get(sent)).toBe(1);
        expect(yield* loggedCommands()).toHaveLength(1);
      }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );

  it.effect(
    "refuses an Action's Command id under a different tag or member",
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

        const linearLayer = Layer.succeed(
          LinearApiClient,
          LinearApiClient.of(() => ({
            getOrganization: Effect.succeed({ id: "linear-org-1" }),
            listActiveProjects: Effect.succeed([]),
          }))
        );

        const envelope = makeCommandEnvelope(connectLinear);
        const { commandId } = envelope;

        yield* deliverAs(owner)(envelope).pipe(
          Effect.provide([linearLayer, testEncryptionLayer])
        );

        const otherTag = yield* deliverAs(owner)(
          CommandEnvelope.make({
            commandId,
            command: RevokeWorkspaceInvitationCommand.make({
              workspaceInvitationId: WorkspaceInvitationId.make(generateUuid()),
            }),
          })
        ).pipe(Effect.flip);

        const otherMember = yield* deliverAs(admin)(envelope).pipe(Effect.flip);

        expect([otherTag, otherMember]).toStrictEqual([
          new CommandConflictError({ commandId }),
          new CommandConflictError({ commandId }),
        ]);
        expect(yield* loggedCommands()).toHaveLength(1);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("keeps a Command whose work after commit fails", () =>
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

      yield* dispatchAs(owner)(
        SuspendWorkspaceMemberCommand.make({
          workspaceMemberId: member.activeWorkspaceMember.id,
        })
      ).pipe(
        Effect.provideService(
          Mailer,
          Mailer.of({
            ...unexpectedMailer,
            sendWorkspaceMemberSuspended: () =>
              Effect.die(new Error("Email delivery unavailable")),
          })
        )
      );

      const database = yield* Database;

      const [stored] = yield* database.drizzle
        .select({ status: workspaceMembersTable.status })
        .from(workspaceMembersTable)
        .where(eq(workspaceMembersTable.id, member.activeWorkspaceMember.id))
        .execute();

      expect(stored?.status).toBe("inactive");
      expect(yield* loggedCommands()).toHaveLength(1);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  // Live clock: Postgres times out the lock wait on a real clock.
  it.live(
    "rolls back a Command that fails after it applied and runs none of its work after commit",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const envelope = makeCommandEnvelope(
          SuspendWorkspaceMemberCommand.make({
            workspaceMemberId: member.activeWorkspaceMember.id,
          })
        );

        const rowLocked = yield* Latch.make();
        const releaseRowLock = yield* Latch.make();

        // The log row references the acting member, so holding that member's row lets the
        // Command apply and then makes its append wait until the lock times out.
        const rowLockHolder = yield* Effect.forkScoped(
          database.drizzle
            .transaction(() =>
              Effect.gen(function* () {
                yield* database.drizzle
                  .execute(
                    sql`select 1 from workspace_members where id = ${owner.activeWorkspaceMember.id} for update`
                  )
                  .pipe(Effect.orDie);

                yield* rowLocked.open;
                yield* releaseRowLock.await;
              })
            )
            .pipe(Effect.orDie)
        );

        yield* rowLocked.await;

        const { sent, mailer } = yield* countingMailer();

        const error = yield* deliverAs(owner)(envelope).pipe(
          Effect.provideService(Mailer, mailer),
          Effect.flip
        );

        yield* releaseRowLock.open;
        yield* Fiber.join(rowLockHolder);

        expect(error).toBeInstanceOf(WorkspaceBusyError);

        const [stored] = yield* database.drizzle
          .select({ status: workspaceMembersTable.status })
          .from(workspaceMembersTable)
          .where(eq(workspaceMembersTable.id, member.activeWorkspaceMember.id))
          .execute();

        expect(stored?.status).toBe("active");
        expect(yield* Ref.get(sent)).toBe(0);
        expect(yield* loggedCommands()).toStrictEqual([]);
      }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );
});
