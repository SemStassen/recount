import { describe, expect, it } from "@effect/vitest";
import { clientsTable, Database, workspaceMembersTable } from "@recount/db";
import { untilAdvisoryLockWaiters } from "@recount/db/tests/harness/postgres";
import {
  Client,
  ClientName,
  ClientNotFoundError,
  CreateClientCommand,
  DeleteClientCommand,
} from "@recount/domain/client";
import {
  CreateProjectCommand,
  DeleteProjectCommand,
  Project,
  projectDefaults,
  ProjectName,
} from "@recount/domain/project";
import { CreateTimeEntryCommand } from "@recount/domain/time-entry";
import { UpdateWorkspaceCommand } from "@recount/domain/workspace";
import { ChangeWorkspaceMemberRoleCommand } from "@recount/domain/workspace-member";
import {
  AuthorizationError,
  ClientId,
  FileId,
  generateUuid,
  IdempotencyConflictError,
  IdempotencyKey,
  Transaction,
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import {
  AppliedPushOutcome,
  RejectedPushOutcome,
} from "@recount/protocol/rpc/sync";
import { eq, sql } from "drizzle-orm";
import { DateTime, Effect, Fiber, Latch, Predicate, Schema } from "effect";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { storedResponses } from "../harness/idempotent-responses.ts";
import { appRpcClientAs, inWorkspace } from "../harness/rpc.ts";
import {
  dispatchAsWorkspaceMember,
  pgliteRuntimeTestLayer,
  postgresRuntimeTestLayer,
} from "../harness/runtime.ts";

const makeKey = () => IdempotencyKey.make(generateUuid());

describe("sync/push", () => {
  it.effect(
    "stops a push at its rejected Command and keeps every Command of the push out of the database and idempotent responses",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();

        const { user } = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const client = yield* appRpcClientAs(user);

        const createBefore = CreateClientCommand.make({
          name: ClientName.make("Acme"),
        });

        const deleteMissing = DeleteClientCommand.make({
          clientId: ClientId.make(generateUuid()),
        });

        const createAfter = CreateClientCommand.make({
          name: ClientName.make("Globex"),
        });

        const outcome = yield* client["sync/push"](
          {
            idempotencyKey: makeKey(),
            commands: [createBefore, deleteMissing, createAfter],
          },
          inWorkspace(workspace.id)
        );

        expect(outcome).toStrictEqual(
          RejectedPushOutcome.make({
            index: 1,
            error: new ClientNotFoundError({
              clientId: deleteMissing.clientId,
            }),
          })
        );

        const storedClients = yield* database.drizzle
          .select({ id: clientsTable.id })
          .from(clientsTable)
          .execute();

        expect(storedClients).toStrictEqual([]);
        expect(yield* storedResponses()).toStrictEqual([]);
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "answers each Command of a push Applied with its encoded result in push order, and a replay with the same outcome in one stored row",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const client = yield* appRpcClientAs(owner.user);

        const createClient = CreateClientCommand.make({
          name: ClientName.make("Acme"),
        });

        const createProject = CreateProjectCommand.make({
          name: ProjectName.make("Website"),
        });

        const deleteProject = DeleteProjectCommand.make({
          projectId: createProject.projectId,
        });

        const idempotencyKey = makeKey();
        const commands = [createClient, createProject, deleteProject] as const;

        const first = yield* client["sync/push"](
          { idempotencyKey, commands },
          inWorkspace(workspace.id)
        );

        const replayed = yield* client["sync/push"](
          { idempotencyKey, commands },
          inWorkspace(workspace.id)
        );

        const responses = yield* storedResponses();

        const encodedClient = yield* Schema.encodeEffect(
          Schema.toCodecJson(Client)
        )(
          Client.make({
            id: createClient.clientId,
            name: createClient.name,
          })
        );

        const encodedProject = yield* Schema.encodeEffect(
          Schema.toCodecJson(Project)
        )(
          Project.make({
            ...projectDefaults,
            id: createProject.projectId,
            name: createProject.name,
          })
        );

        expect(first).toStrictEqual(
          AppliedPushOutcome.make({
            results: [
              {
                tag: "client/CreateClient",
                result: encodedClient,
              },
              {
                tag: "project/CreateProject",
                result: encodedProject,
              },
              {
                tag: "project/DeleteProject",
                result: null,
              },
            ],
          })
        );
        expect(replayed).toStrictEqual(first);
        expect(responses).toHaveLength(1);
        expect(responses[0]).toMatchObject({
          workspaceId: workspace.id,
          workspaceMemberId: owner.activeWorkspaceMember.id,
          idempotencyKey,
          operation:
            "sync/push:client/CreateClient,project/CreateProject,project/DeleteProject",
          workspaceRole: "owner",
        });
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "fails with IdempotencyConflictError when an idempotencyKey is reused for different command tags or by another member, and replays Applied when member and tags match",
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

        const idempotencyKey = makeKey();

        const firstCommand = CreateClientCommand.make({
          name: ClientName.make("Acme"),
        });

        const differentTagCommand = DeleteClientCommand.make({
          clientId: ClientId.make(generateUuid()),
        });

        const sameTagReplayCommand = CreateClientCommand.make({
          name: ClientName.make("Acme Evolved"),
        });

        const applied = yield* ownerClient["sync/push"](
          { idempotencyKey, commands: [firstCommand] },
          inWorkspace(workspace.id)
        );

        const differentTagError = yield* ownerClient["sync/push"](
          { idempotencyKey, commands: [differentTagCommand] },
          inWorkspace(workspace.id)
        ).pipe(Effect.flip);

        const sameTagReplay = yield* ownerClient["sync/push"](
          { idempotencyKey, commands: [sameTagReplayCommand] },
          inWorkspace(workspace.id)
        );

        const otherMemberError = yield* adminClient["sync/push"](
          { idempotencyKey, commands: [firstCommand] },
          inWorkspace(workspace.id)
        ).pipe(Effect.flip);

        const conflict = new IdempotencyConflictError({ idempotencyKey });

        expect(differentTagError).toStrictEqual(conflict);
        expect(sameTagReplay).toStrictEqual(applied);
        expect(otherMemberError).toStrictEqual(conflict);

        const storedClients = yield* database.drizzle
          .select()
          .from(clientsTable)
          .execute();

        expect(storedClients.map((row) => row.name)).toStrictEqual(["Acme"]);
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "refuses a replay after the caller loses access to the result",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const [owner, admin] = yield* Effect.all([
          seedUserWithWorkspaceMembership({ workspace, role: "owner" }),
          seedUserWithWorkspaceMembership({ workspace, role: "admin" }),
        ]);

        const client = yield* appRpcClientAs(admin.user);
        const options = inWorkspace(workspace.id);

        const request = {
          idempotencyKey: makeKey(),
          commands: [
            CreateTimeEntryCommand.make({
              workspaceMemberId: owner.activeWorkspaceMember.id,
              interval: {
                start: DateTime.makeUnsafe("2026-10-01T09:00:00Z"),
                end: DateTime.makeUnsafe("2026-10-01T10:00:00Z"),
              },
            }),
          ] as const,
        };

        const first = yield* client["sync/push"](request, options);
        expect(first._tag).toBe("Applied");
        expect(yield* client["sync/push"](request, options)).toStrictEqual(
          first
        );

        yield* dispatchAsWorkspaceMember(owner)(
          ChangeWorkspaceMemberRoleCommand.make({
            workspaceMemberId: admin.activeWorkspaceMember.id,
            role: "member",
          })
        );

        const replayError = yield* client["sync/push"](request, options).pipe(
          Effect.flip
        );

        expect(replayError).toStrictEqual(
          new WorkspaceAccessDeniedError({ workspaceId: workspace.id })
        );
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "refuses an unauthorized member probing an owner's idempotency key with Rejected AuthorizationError instead of IdempotencyConflictError",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const [owner, member] = yield* Effect.all([
          seedUserWithWorkspaceMembership({ workspace, role: "owner" }),
          seedUserWithWorkspaceMembership({ workspace, role: "member" }),
        ]);

        const ownerClient = yield* appRpcClientAs(owner.user);
        const memberClient = yield* appRpcClientAs(member.user);
        const idempotencyKey = makeKey();

        const firstCommand = CreateClientCommand.make({
          name: ClientName.make("Acme"),
        });

        const applied = yield* ownerClient["sync/push"](
          { idempotencyKey, commands: [firstCommand] },
          inWorkspace(workspace.id)
        );

        expect(applied._tag).toBe("Applied");

        const probeOutcome = yield* memberClient["sync/push"](
          { idempotencyKey, commands: [firstCommand] },
          inWorkspace(workspace.id)
        );

        expect(probeOutcome).toStrictEqual(
          RejectedPushOutcome.make({
            index: 0,
            error: new AuthorizationError({ permission: "manageClients" }),
          })
        );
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

        const defectCommand = UpdateWorkspaceCommand.make({
          patch: { logoFileId: FileId.make(generateUuid()) },
        });

        const defectError = yield* client["sync/push"](
          { idempotencyKey: makeKey(), commands: [defectCommand] },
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
              idempotencyKey: makeKey(),
              commands: [
                CreateClientCommand.make({
                  name: ClientName.make("Blocked"),
                }),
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

        expect(yield* storedResponses()).toStrictEqual([]);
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

        const createProject = CreateProjectCommand.make({
          name: ProjectName.make("Unauthorized Project"),
        });

        const start = DateTime.makeUnsafe("2026-10-01T09:00:00Z");
        const end = DateTime.makeUnsafe("2026-10-01T10:00:00Z");

        const foreignTimeEntry = CreateTimeEntryCommand.make({
          workspaceMemberId: owner.activeWorkspaceMember.id,
          interval: { start, end },
        });

        const inFlightPush = yield* Effect.forkScoped(
          adminClient["sync/push"](
            {
              idempotencyKey: makeKey(),
              commands: [createProject, foreignTimeEntry],
            },
            inWorkspace(workspace.id)
          )
        );

        yield* untilAdvisoryLockWaiters(1);
        yield* releaseLock.open;
        yield* Fiber.join(lockHolder);

        const pushError = yield* Fiber.join(inFlightPush).pipe(Effect.flip);
        expect(pushError).toBeInstanceOf(WorkspaceBusyError);

        expect(yield* storedResponses()).toStrictEqual([]);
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
            idempotencyKey: makeKey(),
            commands: [
              CreateClientCommand.make({
                name: ClientName.make("Contended"),
              }),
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
    "returns WorkspaceBusyError and rolls back the idempotent response row when a row lock inside the transaction times out",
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
            idempotencyKey: makeKey(),
            commands: [
              UpdateWorkspaceCommand.make({
                patch: { logoFileId: null },
              }),
            ],
          },
          inWorkspace(workspace.id)
        ).pipe(Effect.flip);

        expect(pushError).toBeInstanceOf(WorkspaceBusyError);

        yield* releaseRowLock.open;
        yield* Fiber.join(rowLockHolder);

        expect(yield* storedResponses()).toStrictEqual([]);
      }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );
});
