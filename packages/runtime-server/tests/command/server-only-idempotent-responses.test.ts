import { describe, expect, it } from "@effect/vitest";
import {
  Database,
  integrationsTable,
  workspaceMembersTable,
} from "@recount/db";
import { untilAdvisoryLockWaiters } from "@recount/db/tests/harness/postgres";
import { makeCommandEnvelope } from "@recount/domain/command";
import { ProviderUnavailableError } from "@recount/domain/connector";
import { CreateFileCommand } from "@recount/domain/file";
import { ConnectIntegrationCommand } from "@recount/domain/integration";
import { SendWorkspaceInvitationCommand } from "@recount/domain/workspace-invitation";
import { SuspendWorkspaceMemberCommand } from "@recount/domain/workspace-member";
import {
  EmailAddress,
  generateUuid,
  IdempotencyExpiredError,
  Transaction,
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { eq, sql } from "drizzle-orm";
import { Effect, Fiber, Latch, Layer, Redacted, Ref } from "effect";
import { TestClock } from "effect/testing";

import { LinearApiClient } from "#capabilities/connector/adapters";
import { Encryption } from "#encryption";
import { FileStorage } from "#file-storage";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { storedResponses } from "../harness/idempotent-responses.ts";
import {
  deliverAsWorkspaceMember,
  dispatchAsWorkspaceMember,
  makeSignedUpload,
  pgliteRuntimeTestLayer,
  postgresRuntimeTestLayer,
  unexpectedMailer,
} from "../harness/runtime.ts";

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

describe("Server-only Command idempotent responses", () => {
  it.effect(
    "answers the first call with the response as stored, not as apply returned it",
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

        const first = yield* dispatchAsWorkspaceMember(owner)(
          connectLinear
        ).pipe(Effect.provide([linearLayer, testEncryptionLayer]));

        expect(first).toStrictEqual({
          id: connectLinear.integrationId,
          provider: "linear",
        });
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "returns the stored response on retry without applying or mailing again",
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

        const first = yield* deliverAsWorkspaceMember(owner)(envelope).pipe(
          Effect.provideService(Mailer, mailer)
        );

        const retried = yield* deliverAsWorkspaceMember(owner)(envelope).pipe(
          Effect.provideService(Mailer, mailer)
        );

        expect(retried).toStrictEqual(first);
        expect(yield* Ref.get(sent)).toBe(1);
        expect(yield* storedResponses()).toHaveLength(1);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "stores the response without secrets and returns it on retry without preparing again",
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

        const [first, retried] = yield* Effect.all([
          deliverAsWorkspaceMember(owner)(envelope),
          deliverAsWorkspaceMember(owner)(envelope),
        ]).pipe(Effect.provide([linearLayer, testEncryptionLayer]));

        expect(retried).toStrictEqual(first);
        expect(yield* Ref.get(providerReads)).toBe(1);

        const [stored] = yield* storedResponses();

        expect(stored).toMatchObject({
          operation: "integration/ConnectIntegration",
          response: { id: first.id, provider: "linear" },
        });
        expect(JSON.stringify(stored)).not.toContain("linear-token");
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.live(
    "applies one of two concurrent deliveries of a Server-only Command envelope, and the other answers its response without its mail",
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
          Effect.all(
            [
              deliverAsWorkspaceMember(owner)(envelope),
              deliverAsWorkspaceMember(owner)(envelope),
            ],
            {
              concurrency: 2,
            }
          ).pipe(Effect.provideService(Mailer, mailer))
        );

        yield* untilAdvisoryLockWaiters(2);
        yield* releaseLock.open;
        yield* Fiber.join(lockHolder);

        const [first, second] = yield* Fiber.join(deliveries);

        expect(second).toStrictEqual(first);
        expect(yield* Ref.get(sent)).toBe(1);
        expect(yield* storedResponses()).toHaveLength(1);
      }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );

  it.live.each(["succeeds", "fails"] as const)(
    "answers a concurrent delivery with the stored response when its prepare %s after the first delivery commits",
    (secondPrepareOutcome) =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const firstPreparing = yield* Latch.make();
        const secondPreparing = yield* Latch.make();
        const firstCommitted = yield* Latch.make();
        const prepareCalls = yield* Ref.make(0);

        const linearLayer = Layer.succeed(
          LinearApiClient,
          LinearApiClient.of(() => ({
            getOrganization: Effect.gen(function* () {
              const call = yield* Ref.updateAndGet(
                prepareCalls,
                (count) => count + 1
              );

              if (call === 1) {
                yield* firstPreparing.open;
                yield* secondPreparing.await;

                return { id: "linear-org-1" };
              }

              yield* secondPreparing.open;
              yield* firstCommitted.await;

              if (secondPrepareOutcome === "succeeds") {
                return { id: "linear-org-1" };
              }

              return yield* new ProviderUnavailableError({
                provider: "linear",
              });
            }),
            listActiveProjects: Effect.succeed([]),
          }))
        );

        const envelope = makeCommandEnvelope(connectLinear);

        const firstDelivery = yield* Effect.forkScoped(
          deliverAsWorkspaceMember(owner)(envelope).pipe(
            Effect.provide([linearLayer, testEncryptionLayer])
          )
        );

        yield* firstPreparing.await;

        const secondDelivery = yield* Effect.forkScoped(
          deliverAsWorkspaceMember(owner)(envelope).pipe(
            Effect.provide([linearLayer, testEncryptionLayer])
          )
        );

        const first = yield* Fiber.join(firstDelivery);

        yield* firstCommitted.open;

        const second = yield* Fiber.join(secondDelivery);

        expect(second).toStrictEqual(first);
        expect(yield* Ref.get(prepareCalls)).toBe(2);
        expect(yield* storedResponses()).toHaveLength(1);

        const integrations = yield* database.drizzle
          .select({ id: integrationsTable.id })
          .from(integrationsTable)
          .where(eq(integrationsTable.workspaceId, workspace.id))
          .execute();

        expect(integrations).toStrictEqual([{ id: first.id }]);
      }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );

  it.effect("keeps a Command whose work after commit fails", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const workspaceMember = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      yield* dispatchAsWorkspaceMember(owner)(
        SuspendWorkspaceMemberCommand.make({
          workspaceMemberId: workspaceMember.activeWorkspaceMember.id,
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
        .where(
          eq(workspaceMembersTable.id, workspaceMember.activeWorkspaceMember.id)
        )
        .execute();

      expect(stored?.status).toBe("inactive");
      expect(yield* storedResponses()).toHaveLength(1);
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

        const workspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const envelope = makeCommandEnvelope(
          SuspendWorkspaceMemberCommand.make({
            workspaceMemberId: workspaceMember.activeWorkspaceMember.id,
          })
        );

        const rowLocked = yield* Latch.make();
        const releaseRowLock = yield* Latch.make();

        // The idempotent response row references the acting Workspace Member, so holding that
        // Workspace Member's row lets the Command apply and then makes its insert wait until the
        // lock times out.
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

        const error = yield* deliverAsWorkspaceMember(owner)(envelope).pipe(
          Effect.provideService(Mailer, mailer),
          Effect.flip
        );

        yield* releaseRowLock.open;
        yield* Fiber.join(rowLockHolder);

        expect(error).toBeInstanceOf(WorkspaceBusyError);

        const [stored] = yield* database.drizzle
          .select({ status: workspaceMembersTable.status })
          .from(workspaceMembersTable)
          .where(
            eq(
              workspaceMembersTable.id,
              workspaceMember.activeWorkspaceMember.id
            )
          )
          .execute();

        expect(stored?.status).toBe("active");
        expect(yield* Ref.get(sent)).toBe(0);
        expect(yield* storedResponses()).toStrictEqual([]);
      }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );

  it.effect(
    "refuses a Server-only Command retry by a suspended Workspace Member with an in-flight WorkspaceActor",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const [owner, admin] = yield* Effect.all([
          seedUserWithWorkspaceMembership({ workspace, role: "owner" }),
          seedUserWithWorkspaceMembership({ workspace, role: "admin" }),
        ]);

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

        const { mailer } = yield* countingMailer();
        const envelope = makeCommandEnvelope(connectLinear);

        yield* deliverAsWorkspaceMember(admin)(envelope).pipe(
          Effect.provide([linearLayer, testEncryptionLayer])
        );

        yield* dispatchAsWorkspaceMember(owner)(
          SuspendWorkspaceMemberCommand.make({
            workspaceMemberId: admin.activeWorkspaceMember.id,
          })
        ).pipe(Effect.provideService(Mailer, mailer));

        const error = yield* deliverAsWorkspaceMember(admin)(envelope).pipe(
          Effect.provide([linearLayer, testEncryptionLayer]),
          Effect.flip
        );

        expect(error).toStrictEqual(
          new WorkspaceAccessDeniedError({ workspaceId: workspace.id })
        );
        expect(yield* Ref.get(providerReads)).toBe(1);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "returns the stored file/CreateFile response only until the signed upload URL expires",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const uploadUrlCalls = yield* Ref.make(0);

        const fileStorageLayer = Layer.succeed(
          FileStorage,
          FileStorage.of({
            createSignedUploadUrl: Effect.fnUntraced(function* ({ key }) {
              yield* Ref.update(uploadUrlCalls, (count) => count + 1);

              const signedUpload = yield* makeSignedUpload(
                `https://files.example.com/${key}`
              );

              yield* TestClock.adjust("1 minute");

              return signedUpload;
            }),
            get: () => Effect.succeedNone,
          })
        );

        const envelope = makeCommandEnvelope(
          CreateFileCommand.make({ contentType: "image/png" })
        );

        const first = yield* deliverAsWorkspaceMember(owner)(envelope).pipe(
          Effect.provide(fileStorageLayer)
        );

        yield* TestClock.adjust("3 minutes");

        const retried = yield* deliverAsWorkspaceMember(owner)(envelope).pipe(
          Effect.provide(fileStorageLayer)
        );

        expect(retried).toStrictEqual(first);
        expect(yield* Ref.get(uploadUrlCalls)).toBe(1);

        yield* TestClock.adjust("1 minute");

        const expired = yield* deliverAsWorkspaceMember(owner)(envelope).pipe(
          Effect.provide(fileStorageLayer),
          Effect.flip
        );

        expect(expired).toStrictEqual(
          new IdempotencyExpiredError({
            idempotencyKey: envelope.idempotencyKey,
          })
        );
        expect(yield* Ref.get(uploadUrlCalls)).toBe(1);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
