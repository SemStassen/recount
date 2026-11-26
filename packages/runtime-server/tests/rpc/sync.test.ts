import { describe, expect, it } from "@effect/vitest";
import {
  clientsTable,
  commandLogTable,
  Database,
  workspaceMembersTable,
} from "@recount/db";
import { untilAdvisoryLockWaiters } from "@recount/db/tests/harness/postgres";
import {
  Client,
  ClientName,
  ClientNotFoundError,
  CreateClientCommand,
  DeleteClientCommand,
} from "@recount/domain/client";
import { makeCommandEnvelope } from "@recount/domain/command";
import { CreateProjectCommand, ProjectName } from "@recount/domain/project";
import { CreateTimeEntryCommand } from "@recount/domain/time-entry";
import { UpdateWorkspaceCommand } from "@recount/domain/workspace";
import {
  ActorVia,
  ClientId,
  CommandConflictError,
  FileId,
  generateUuid,
  Transaction,
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import { desktopVersionHeader } from "@recount/protocol/rpc/desktop-version";
import {
  makeAppliedOutcome,
  NotAppliedOutcome,
  RejectedOutcome,
} from "@recount/protocol/rpc/sync";
import { eq, sql } from "drizzle-orm";
import { DateTime, Effect, Fiber, Latch, Predicate, Schema } from "effect";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { appRpcClientAs, inWorkspace } from "../harness/rpc.ts";
import {
  pgliteRuntimeTestLayer,
  postgresRuntimeTestLayer,
} from "../harness/runtime.ts";

describe("sync/push", () => {
  it.effect(
    "stops a push at its rejected Command and keeps every Command of the push out of the database and the log",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();

        const { user } = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const client = yield* appRpcClientAs(user);

        const createBefore = makeCommandEnvelope(
          CreateClientCommand.make({ name: ClientName.make("Acme") })
        );

        const deleteMissing = DeleteClientCommand.make({
          clientId: ClientId.make(generateUuid()),
        });

        const rejected = makeCommandEnvelope(deleteMissing);

        const createAfter = makeCommandEnvelope(
          CreateClientCommand.make({ name: ClientName.make("Globex") })
        );

        const outcomes = yield* client["sync/push"](
          { commands: [createBefore, rejected, createAfter] },
          inWorkspace(workspace.id)
        );

        expect(outcomes).toStrictEqual([
          NotAppliedOutcome.make({ commandId: createBefore.commandId }),
          RejectedOutcome.make({
            commandId: rejected.commandId,
            error: new ClientNotFoundError({
              clientId: deleteMissing.clientId,
            }),
          }),
          NotAppliedOutcome.make({ commandId: createAfter.commandId }),
        ]);

        const storedClients = yield* database.drizzle
          .select({ id: clientsTable.id })
          .from(clientsTable)
          .execute();

        const logged = yield* database.drizzle
          .select({ commandId: commandLogTable.commandId })
          .from(commandLogTable)
          .execute();

        expect(storedClients).toStrictEqual([]);
        expect(logged).toStrictEqual([]);
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "answers NotApplied for a logged Command that a rejected Command of a later push stops, and Applied again on its own",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const { user } = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const client = yield* appRpcClientAs(user);

        const logged = makeCommandEnvelope(
          CreateClientCommand.make({ name: ClientName.make("Acme") })
        );

        const deleteMissing = DeleteClientCommand.make({
          clientId: ClientId.make(generateUuid()),
        });

        const rejected = makeCommandEnvelope(deleteMissing);

        const [applied] = yield* client["sync/push"](
          { commands: [logged] },
          inWorkspace(workspace.id)
        );

        const mixed = yield* client["sync/push"](
          { commands: [logged, rejected] },
          inWorkspace(workspace.id)
        );

        const alone = yield* client["sync/push"](
          { commands: [logged] },
          inWorkspace(workspace.id)
        );

        expect(mixed).toStrictEqual([
          NotAppliedOutcome.make({ commandId: logged.commandId }),
          RejectedOutcome.make({
            commandId: rejected.commandId,
            error: new ClientNotFoundError({
              clientId: deleteMissing.clientId,
            }),
          }),
        ]);
        expect(alone).toStrictEqual([applied]);
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "answers a replayed push Applied with the stored results and logs nothing again",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();

        const { user } = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const client = yield* appRpcClientAs(user);

        const commands = [
          makeCommandEnvelope(
            CreateClientCommand.make({ name: ClientName.make("Acme") })
          ),
          makeCommandEnvelope(
            CreateProjectCommand.make({ name: ProjectName.make("Website") })
          ),
        ] as const;

        const first = yield* client["sync/push"](
          { commands },
          inWorkspace(workspace.id)
        );

        const replayed = yield* client["sync/push"](
          { commands },
          inWorkspace(workspace.id)
        );

        const logged = yield* database.drizzle
          .select({ commandId: commandLogTable.commandId })
          .from(commandLogTable)
          .orderBy(commandLogTable.seq)
          .execute();

        expect(first.map(({ _tag }) => _tag)).toStrictEqual([
          "Applied",
          "Applied",
        ]);
        expect(replayed).toStrictEqual(first);
        expect(logged).toStrictEqual(
          commands.map(({ commandId }) => ({ commandId }))
        );
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "logs the desktop build that pushed a Command, and null for a browser",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();

        const { user } = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const client = yield* appRpcClientAs(user);

        const fromDesktop = makeCommandEnvelope(
          CreateClientCommand.make({ name: ClientName.make("Acme") })
        );

        const fromBrowser = makeCommandEnvelope(
          CreateClientCommand.make({ name: ClientName.make("Globex") })
        );

        yield* client["sync/push"](
          { commands: [fromDesktop] },
          {
            headers: {
              ...inWorkspace(workspace.id).headers,
              [desktopVersionHeader]: "1.2.3",
            },
          }
        );

        yield* client["sync/push"](
          { commands: [fromBrowser] },
          inWorkspace(workspace.id)
        );

        const logged = yield* database.drizzle
          .select({
            commandId: commandLogTable.commandId,
            via: commandLogTable.via,
          })
          .from(commandLogTable)
          .orderBy(commandLogTable.seq)
          .execute();

        const desktopVersions = yield* Effect.forEach(logged, ({ via }) =>
          Schema.decodeUnknownEffect(ActorVia)(via).pipe(
            Effect.map(({ desktopVersion }) => desktopVersion)
          )
        );

        expect(logged.map(({ commandId }) => commandId)).toStrictEqual([
          fromDesktop.commandId,
          fromBrowser.commandId,
        ]);
        expect(desktopVersions).toStrictEqual(["1.2.3", null]);
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "rejects a CommandId reused for a different tag or by another member with CommandConflictError, and answers Applied again when member and tag match",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();

        const [owner, admin] = yield* Effect.all([
          seedUserWithWorkspaceMembership({
            workspace,
            role: "owner",
          }),
          seedUserWithWorkspaceMembership({
            workspace,
            role: "admin",
          }),
        ]);

        const ownerClient = yield* appRpcClientAs(owner.user);
        const adminClient = yield* appRpcClientAs(admin.user);

        const firstEnvelope = makeCommandEnvelope(
          CreateClientCommand.make({ name: ClientName.make("Acme") })
        );

        const differentTagSameId = {
          commandId: firstEnvelope.commandId,
          command: DeleteClientCommand.make({
            clientId: ClientId.make(generateUuid()),
          }),
        };

        const sameTagReplay = {
          commandId: firstEnvelope.commandId,
          command: CreateClientCommand.make({
            name: ClientName.make("Acme Evolved"),
          }),
        };

        const ownerOutcomes = yield* Effect.forEach(
          [firstEnvelope, differentTagSameId, sameTagReplay],
          (envelope) =>
            ownerClient["sync/push"](
              { commands: [envelope] },
              inWorkspace(workspace.id)
            ),
          { concurrency: 1 }
        );

        const conflict = RejectedOutcome.make({
          commandId: firstEnvelope.commandId,
          error: new CommandConflictError({
            commandId: firstEnvelope.commandId,
          }),
        });

        const applied = makeAppliedOutcome(
          "client/CreateClient",
          firstEnvelope.commandId,
          Client.make({
            id: firstEnvelope.command.clientId,
            name: firstEnvelope.command.name,
          })
        );

        expect(ownerOutcomes).toStrictEqual([[applied], [conflict], [applied]]);

        const otherMemberOutcomes = yield* adminClient["sync/push"](
          { commands: [firstEnvelope] },
          inWorkspace(workspace.id)
        );

        expect(otherMemberOutcomes).toStrictEqual([conflict]);

        const storedClients = yield* database.drizzle
          .select()
          .from(clientsTable)
          .execute();

        expect(storedClients.map((row) => row.name)).toStrictEqual(["Acme"]);
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "fails the push with InternalServerError on an unexpected defect so the outbox retries",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const { user } = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const client = yield* appRpcClientAs(user);

        const defectEnvelope = makeCommandEnvelope(
          UpdateWorkspaceCommand.make({
            patch: { logoFileId: FileId.make(generateUuid()) },
          })
        );

        const defectError = yield* client["sync/push"](
          { commands: [defectEnvelope] },
          inWorkspace(workspace.id)
        ).pipe(Effect.flip);

        expect(Predicate.isTagged(defectError, "InternalServerError")).toBe(
          true
        );
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.live(
    "returns WorkspaceAccessDeniedError when a member is suspended after middleware resolves but before acquiring the Workspace lock",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const transaction = yield* Transaction;
        const workspace = yield* seedWorkspace();

        const targetAdmin = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const adminClient = yield* appRpcClientAs(targetAdmin.user);
        const lockHeld = yield* Latch.make();
        const releaseLock = yield* Latch.make();

        const lockHolder = yield* Effect.forkScoped(
          transaction.withTransaction(workspace.id)(
            Effect.gen(function* () {
              yield* lockHeld.open;
              yield* releaseLock.await;
              yield* database.drizzle
                .update(workspaceMembersTable)
                .set({ status: "inactive", role: null })
                .where(
                  eq(
                    workspaceMembersTable.id,
                    targetAdmin.activeWorkspaceMember.id
                  )
                )
                .execute()
                .pipe(Effect.orDie);
            })
          )
        );

        yield* lockHeld.await;

        const inFlightPush = yield* Effect.forkScoped(
          adminClient["sync/push"](
            {
              commands: [
                makeCommandEnvelope(
                  CreateClientCommand.make({
                    name: ClientName.make("Blocked"),
                  })
                ),
              ],
            },
            inWorkspace(workspace.id)
          )
        );

        yield* untilAdvisoryLockWaiters(1);
        yield* releaseLock.open;
        yield* Fiber.join(lockHolder);

        const pushError = yield* Fiber.join(inFlightPush).pipe(Effect.flip);
        expect(pushError).toBeInstanceOf(WorkspaceAccessDeniedError);

        const logged = yield* database.drizzle
          .select()
          .from(commandLogTable)
          .execute();

        expect(logged).toStrictEqual([]);
      }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );

  it.live(
    "returns WorkspaceBusyError when a member's role changes after middleware resolves but before acquiring the Workspace lock",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const transaction = yield* Transaction;
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const demotedAdmin = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const adminClient = yield* appRpcClientAs(demotedAdmin.user);
        const lockHeld = yield* Latch.make();
        const releaseLock = yield* Latch.make();

        const lockHolder = yield* Effect.forkScoped(
          transaction.withTransaction(workspace.id)(
            Effect.gen(function* () {
              yield* lockHeld.open;
              yield* releaseLock.await;
              yield* database.drizzle
                .update(workspaceMembersTable)
                .set({ role: "member" })
                .where(
                  eq(
                    workspaceMembersTable.id,
                    demotedAdmin.activeWorkspaceMember.id
                  )
                )
                .execute()
                .pipe(Effect.orDie);
            })
          )
        );

        yield* lockHeld.await;

        const createProjectEnvelope = makeCommandEnvelope(
          CreateProjectCommand.make({
            name: ProjectName.make("Unauthorized Project"),
          })
        );

        const start = DateTime.makeUnsafe("2026-10-01T09:00:00Z");
        const end = DateTime.makeUnsafe("2026-10-01T10:00:00Z");

        const foreignTimeEntryEnvelope = makeCommandEnvelope(
          CreateTimeEntryCommand.make({
            workspaceMemberId: owner.activeWorkspaceMember.id,
            interval: { start, end },
          })
        );

        const inFlightPush = yield* Effect.forkScoped(
          adminClient["sync/push"](
            {
              commands: [createProjectEnvelope, foreignTimeEntryEnvelope],
            },
            inWorkspace(workspace.id)
          )
        );

        yield* untilAdvisoryLockWaiters(1);
        yield* releaseLock.open;
        yield* Fiber.join(lockHolder);

        const pushError = yield* Fiber.join(inFlightPush).pipe(Effect.flip);
        expect(pushError).toBeInstanceOf(WorkspaceBusyError);

        const logged = yield* database.drizzle
          .select()
          .from(commandLogTable)
          .execute();

        expect(logged).toStrictEqual([]);
      }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );

  it.live(
    "returns WorkspaceBusyError when another transaction holds the Workspace lock past lock_timeout",
    () =>
      Effect.gen(function* () {
        const transaction = yield* Transaction;
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const client = yield* appRpcClientAs(owner.user);
        const lockHeld = yield* Latch.make();
        const releaseLock = yield* Latch.make();

        const lockHolder = yield* Effect.forkScoped(
          transaction.withTransaction(workspace.id)(
            Effect.gen(function* () {
              yield* lockHeld.open;
              yield* releaseLock.await;
            })
          )
        );

        yield* lockHeld.await;

        const pushError = yield* client["sync/push"](
          {
            commands: [
              makeCommandEnvelope(
                CreateClientCommand.make({
                  name: ClientName.make("Contended"),
                })
              ),
            ],
          },
          inWorkspace(workspace.id)
        ).pipe(Effect.flip);

        expect(pushError).toBeInstanceOf(WorkspaceBusyError);

        yield* releaseLock.open;
        yield* Fiber.join(lockHolder);
      }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );

  it.live(
    "returns WorkspaceBusyError and rolls back the Command Log row when a row lock inside the transaction times out",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const client = yield* appRpcClientAs(owner.user);
        const rowLocked = yield* Latch.make();
        const releaseRowLock = yield* Latch.make();

        const rowLockHolder = yield* Effect.forkScoped(
          database.drizzle
            .transaction(() =>
              Effect.gen(function* () {
                yield* database.drizzle
                  .execute(
                    sql`select 1 from workspaces where id = ${workspace.id} for update`
                  )
                  .pipe(Effect.orDie);

                yield* rowLocked.open;
                yield* releaseRowLock.await;
              })
            )
            .pipe(Effect.orDie)
        );

        yield* rowLocked.await;

        const pushError = yield* client["sync/push"](
          {
            commands: [
              makeCommandEnvelope(
                UpdateWorkspaceCommand.make({
                  patch: { logoFileId: null },
                })
              ),
            ],
          },
          inWorkspace(workspace.id)
        ).pipe(Effect.flip);

        expect(pushError).toBeInstanceOf(WorkspaceBusyError);

        yield* releaseRowLock.open;
        yield* Fiber.join(rowLockHolder);

        const logged = yield* database.drizzle
          .select()
          .from(commandLogTable)
          .execute();

        expect(logged).toStrictEqual([]);
      }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );
});
