import { describe, expect, it } from "@effect/vitest";
import { Database, clientsTable, projectsTable } from "@recount/db";
import {
  Client,
  ClientName,
  ClientNotFoundError,
  ClientOperations,
} from "@recount/domain/client";
import {
  ClientNotAssignableError,
  CreateProjectCommand,
  Project,
  ProjectName,
  ProjectOperations,
} from "@recount/domain/project";
import {
  ClientId,
  HexColor,
  ProjectId,
  Transaction,
  generateUUID,
} from "@recount/kernel";
import { eq } from "drizzle-orm";
import { DateTime, Effect } from "effect";
import { TestClock } from "effect/testing";

import { ClientQueries } from "../../src/capabilities/client/client-queries.ts";
import { ProjectQueries } from "../../src/capabilities/project/project-queries.ts";
import { asMember, RuntimeTestLayer } from "../harness/runtime.ts";
import { seedClient } from "../seed/client.ts";
import { seedProject } from "../seed/project.ts";
import { seedWorkspaceMember } from "../seed/workspace-member.ts";
import { seedWorkspace } from "../seed/workspace.ts";

const setup = Effect.gen(function* () {
  const workspace = yield* seedWorkspace();
  const otherWorkspace = yield* seedWorkspace();
  const workspaceClient = yield* seedClient({ workspace, name: "Client" });

  return {
    workspace,
    otherWorkspace,
    ownerMember: yield* seedWorkspaceMember({ workspace, role: "owner" }),
    workspaceClient,
    projectWithClient: yield* seedProject({
      workspace,
      client: workspaceClient,
      name: "Project with client",
    }),
    projectWithoutClient: yield* seedProject({
      workspace,
      name: "Project without client",
    }),
    otherWorkspaceArchivedClient: yield* seedClient({
      workspace: otherWorkspace,
      name: "Other workspace archived client",
      archivedAt: DateTime.makeUnsafe("2026-10-01T09:00:00Z"),
    }),
  };
});

describe("client archival and project assignment", () => {
  it.effect("rolls back nested client and project workflows together", () =>
    Effect.gen(function* () {
      const {
        ownerMember,
        workspaceClient,
        projectWithClient,
        projectWithoutClient,
      } = yield* setup;

      yield* Effect.gen(function* () {
        const clientOperations = yield* ClientOperations;
        const projectOperations = yield* ProjectOperations;
        const transaction = yield* Transaction;
        const clientQueries = yield* ClientQueries;
        const projectQueries = yield* ProjectQueries;

        const error = yield* transaction
          .run(
            Effect.gen(function* () {
              const created = yield* clientOperations.create(
                Client.make({
                  id: ClientId.make(generateUUID()),
                  name: ClientName.make("Rolled back"),
                })
              );

              yield* projectOperations.create(
                Project.make(
                  yield* CreateProjectCommand.makeEffect({
                    name: ProjectName.make("Rolled back"),
                    clientId: created.id,
                  })
                )
              );

              return yield* Effect.fail("abort outer workflow");
            })
          )
          .pipe(Effect.flip);

        expect(error).toBe("abort outer workflow");
        expect(
          (yield* clientQueries.list).map((client) => client.id)
        ).toStrictEqual([workspaceClient.id]);
        expect(
          (yield* projectQueries.list).map((project) => project.id).toSorted()
        ).toStrictEqual(
          [projectWithClient.id, projectWithoutClient.id].toSorted()
        );
      }).pipe(asMember(ownerMember));
    }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect("enforces the project's client workspace in the database", () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const { workspace, otherWorkspace, workspaceClient } = yield* setup;

      const rejected = yield* database.drizzle
        .insert(projectsTable)
        .values({
          workspaceId: otherWorkspace.id,
          clientId: workspaceClient.id,
          name: "Cross-workspace link",
        })
        .execute()
        .pipe(Effect.exit);

      expect(rejected._tag).toBe("Failure");

      const [project] = yield* database.drizzle
        .insert(projectsTable)
        .values({
          workspaceId: workspace.id,
          clientId: workspaceClient.id,
          name: "Same-workspace link",
        })
        .returning()
        .execute();

      expect(project?.clientId).toBe(workspaceClient.id);
    }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect(
    "persists archive/unarchive, preserves the first archive time, and exposes archived clients in reads",
    () =>
      Effect.gen(function* () {
        const { ownerMember, workspaceClient } = yield* setup;

        yield* Effect.gen(function* () {
          const clientOperations = yield* ClientOperations;
          const clientQueries = yield* ClientQueries;

          const archived = yield* clientOperations.archive(workspaceClient.id);

          expect(archived.archivedAt).not.toBeNull();

          yield* TestClock.adjust("1 minute");

          const repeated = yield* clientOperations.archive(workspaceClient.id);

          expect(repeated.archivedAt).toStrictEqual(archived.archivedAt);
          expect(
            (yield* clientQueries.getById(workspaceClient.id)).archivedAt
          ).toStrictEqual(archived.archivedAt);
          expect(
            (yield* clientQueries.list).map((entry) => entry.id)
          ).toStrictEqual([workspaceClient.id]);

          const unarchived = yield* clientOperations.unarchive(
            workspaceClient.id
          );

          expect(unarchived.archivedAt).toBeNull();
          expect(
            (yield* clientQueries.getById(workspaceClient.id)).archivedAt
          ).toBeNull();
          expect(
            (yield* clientOperations.unarchive(workspaceClient.id)).archivedAt
          ).toBeNull();
        }).pipe(asMember(ownerMember));
      }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect(
    "rejects new archived-client assignments, preserves existing links, and permits reassignment after unarchive",
    () =>
      Effect.gen(function* () {
        const {
          ownerMember,
          workspaceClient,
          projectWithClient,
          projectWithoutClient,
        } = yield* setup;

        yield* Effect.gen(function* () {
          const clientOperations = yield* ClientOperations;
          const projectOperations = yield* ProjectOperations;
          const projectQueries = yield* ProjectQueries;

          yield* clientOperations.archive(workspaceClient.id);

          const rejectedCreate = yield* projectOperations
            .create(
              Project.make(
                yield* CreateProjectCommand.makeEffect({
                  name: ProjectName.make("Rejected"),
                  clientId: workspaceClient.id,
                })
              )
            )
            .pipe(Effect.flip);

          expect(rejectedCreate).toStrictEqual(
            new ClientNotAssignableError({ clientId: workspaceClient.id })
          );

          const rejectedDerived = yield* projectOperations
            .create(
              Project.make({
                isBillable: false,
                color: HexColor.make("#ffffff"),
                id: ProjectId.make(generateUUID()),
                name: ProjectName.make("Derived"),
                clientId: workspaceClient.id,
                summary: "",
              })
            )
            .pipe(Effect.flip);

          expect(rejectedDerived).toStrictEqual(
            new ClientNotAssignableError({ clientId: workspaceClient.id })
          );

          const rejectedUpdate = yield* projectOperations
            .update(projectWithoutClient.id, {
              clientId: workspaceClient.id,
              name: ProjectName.make("Should not persist"),
            })
            .pipe(Effect.flip);

          expect(rejectedUpdate).toStrictEqual(
            new ClientNotAssignableError({ clientId: workspaceClient.id })
          );
          expect(yield* projectQueries.list).toHaveLength(2);
          expect(
            (yield* projectQueries.getById(projectWithoutClient.id)).clientId
          ).toBeNull();
          expect(
            (yield* projectQueries.getById(projectWithoutClient.id)).name
          ).toBe("Project without client");

          const renamed = yield* projectOperations.update(
            projectWithClient.id,
            {
              name: ProjectName.make("Renamed"),
            }
          );

          expect(renamed.clientId).toBe(workspaceClient.id);

          const unchanged = yield* projectOperations.update(
            projectWithClient.id,
            {
              clientId: workspaceClient.id,
            }
          );

          expect(unchanged.clientId).toBe(workspaceClient.id);
          yield* projectOperations.update(projectWithClient.id, {
            clientId: null,
          });
          expect(
            (yield* projectQueries.getById(projectWithClient.id)).clientId
          ).toBeNull();
          yield* clientOperations.unarchive(workspaceClient.id);
          yield* projectOperations.update(projectWithoutClient.id, {
            clientId: workspaceClient.id,
          });
          expect(
            (yield* projectQueries.getById(projectWithoutClient.id)).clientId
          ).toBe(workspaceClient.id);
        }).pipe(asMember(ownerMember));
      }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect(
    "treats other-Workspace and missing clients as unavailable for assignment, archive, and unarchive",
    () =>
      Effect.gen(function* () {
        const { ownerMember, otherWorkspaceArchivedClient } = yield* setup;

        yield* Effect.gen(function* () {
          const database = yield* Database;
          const clientOperations = yield* ClientOperations;
          const projectOperations = yield* ProjectOperations;
          const missingId = ClientId.make(generateUUID());

          for (const id of [otherWorkspaceArchivedClient.id, missingId]) {
            expect(
              yield* clientOperations.archive(id).pipe(Effect.flip)
            ).toStrictEqual(new ClientNotFoundError({ clientId: id }));
            expect(
              yield* clientOperations.unarchive(id).pipe(Effect.flip)
            ).toStrictEqual(new ClientNotFoundError({ clientId: id }));
            expect(
              yield* projectOperations
                .create(
                  Project.make(
                    yield* CreateProjectCommand.makeEffect({
                      name: ProjectName.make("Invalid"),
                      clientId: id,
                    })
                  )
                )
                .pipe(Effect.flip)
            ).toStrictEqual(new ClientNotFoundError({ clientId: id }));
          }

          const [stored] = yield* database.drizzle
            .select()
            .from(clientsTable)
            .where(eq(clientsTable.id, otherWorkspaceArchivedClient.id))
            .execute();

          expect(stored?.archivedAt).not.toBeNull();
        }).pipe(asMember(ownerMember));
      }).pipe(Effect.provide(RuntimeTestLayer))
  );
});
