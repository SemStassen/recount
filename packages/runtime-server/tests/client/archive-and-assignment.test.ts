import { describe, expect, it } from "@effect/vitest";
import { Database, clientsTable, projectsTable } from "@recount/db";
import {
  ClientInUseError,
  ClientName,
  ClientNotFoundError,
  ClientOperations,
  ArchiveClientCommand,
  CreateClientCommand,
  DeleteClientCommand,
  UnarchiveClientCommand,
} from "@recount/domain/client";
import {
  ClientNotAssignableError,
  CreateProjectCommand,
  ProjectName,
  ProjectOperations,
  UpdateProjectCommand,
} from "@recount/domain/project";
import {
  ClientId,
  HexColor,
  ProjectId,
  Transaction,
  generateUuid,
} from "@recount/kernel";
import { eq } from "drizzle-orm";
import { DateTime, Effect } from "effect";

import { seedClient } from "../../seed/client.ts";
import { seedProject } from "../../seed/project.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ClientQueries } from "../../src/capabilities/client/client-queries.ts";
import { ProjectQueries } from "../../src/capabilities/project/project-queries.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const setup = Effect.gen(function* () {
  const workspace = yield* seedWorkspace();
  const otherWorkspace = yield* seedWorkspace();
  const workspaceClient = yield* seedClient({ workspace });

  return {
    workspace,
    otherWorkspace,
    ownerMember: yield* seedUserWithWorkspaceMembership({
      workspace,
      role: "owner",
    }),
    workspaceClient,
    projectWithClient: yield* seedProject({
      workspace,
      client: workspaceClient,
    }),
    projectWithoutClient: yield* seedProject({
      workspace,
      name: "Project without client",
    }),
    otherWorkspaceArchivedClient: yield* seedClient({
      workspace: otherWorkspace,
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

      const clientOperations = yield* ClientOperations.pipe(
        asMember(ownerMember)
      );

      const projectOperations = yield* ProjectOperations.pipe(
        asMember(ownerMember)
      );

      const transaction = yield* Transaction;
      const clientQueries = yield* ClientQueries.pipe(asMember(ownerMember));
      const projectQueries = yield* ProjectQueries.pipe(asMember(ownerMember));

      const error = yield* transaction
        .run(
          Effect.gen(function* () {
            const created = yield* clientOperations.create(
              CreateClientCommand.make({
                input: {
                  id: ClientId.make(generateUuid()),
                  name: ClientName.make("Rolled back"),
                },
              })
            );

            yield* projectOperations.create(
              CreateProjectCommand.make(
                yield* CreateProjectCommand.makeEffect({
                  input: {
                    name: ProjectName.make("Rolled back"),
                    clientId: created.id,
                  },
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
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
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
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "persists archive/unarchive, preserves the first archive time, and exposes archived clients in reads",
    () =>
      Effect.gen(function* () {
        const { ownerMember, workspaceClient } = yield* setup;

        const clientOperations = yield* ClientOperations.pipe(
          asMember(ownerMember)
        );

        const clientQueries = yield* ClientQueries.pipe(asMember(ownerMember));

        const firstArchivedAt = DateTime.makeUnsafe("2026-10-01T09:00:00Z");

        const archived = yield* clientOperations.archive(
          ArchiveClientCommand.make({
            input: {
              id: workspaceClient.id,
              archivedAt: firstArchivedAt,
            },
          })
        );

        expect(archived.archivedAt).toStrictEqual(firstArchivedAt);

        const repeated = yield* clientOperations.archive(
          ArchiveClientCommand.make({
            input: {
              id: workspaceClient.id,
              archivedAt: DateTime.makeUnsafe("2026-10-02T09:00:00Z"),
            },
          })
        );

        expect(repeated.archivedAt).toStrictEqual(archived.archivedAt);
        expect(
          (yield* clientQueries.getById(workspaceClient.id)).archivedAt
        ).toStrictEqual(archived.archivedAt);
        expect(
          (yield* clientQueries.list).map((entry) => entry.id)
        ).toStrictEqual([workspaceClient.id]);

        const unarchived = yield* clientOperations.unarchive(
          UnarchiveClientCommand.make({
            input: {
              id: workspaceClient.id,
            },
          })
        );

        expect(unarchived.archivedAt).toBeNull();
        expect(
          (yield* clientQueries.getById(workspaceClient.id)).archivedAt
        ).toBeNull();
        expect(
          (yield* clientOperations.unarchive(
            UnarchiveClientCommand.make({ input: { id: workspaceClient.id } })
          )).archivedAt
        ).toBeNull();
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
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

        const clientOperations = yield* ClientOperations.pipe(
          asMember(ownerMember)
        );

        const projectOperations = yield* ProjectOperations.pipe(
          asMember(ownerMember)
        );

        const projectQueries = yield* ProjectQueries.pipe(
          asMember(ownerMember)
        );

        yield* clientOperations.archive(
          ArchiveClientCommand.make({
            input: {
              id: workspaceClient.id,
              archivedAt: DateTime.makeUnsafe("2026-10-01T09:00:00Z"),
            },
          })
        );

        const rejectedCreate = yield* projectOperations
          .create(
            CreateProjectCommand.make(
              yield* CreateProjectCommand.makeEffect({
                input: {
                  name: ProjectName.make("Rejected"),
                  clientId: workspaceClient.id,
                },
              })
            )
          )
          .pipe(Effect.flip);

        expect(rejectedCreate).toStrictEqual(
          new ClientNotAssignableError({ clientId: workspaceClient.id })
        );

        const rejectedDerived = yield* projectOperations
          .create(
            CreateProjectCommand.make({
              input: {
                isBillable: false,
                color: HexColor.make("#ffffff"),
                id: ProjectId.make(generateUuid()),
                name: ProjectName.make("Derived"),
                clientId: workspaceClient.id,
                summary: "",
              },
            })
          )
          .pipe(Effect.flip);

        expect(rejectedDerived).toStrictEqual(
          new ClientNotAssignableError({ clientId: workspaceClient.id })
        );

        const rejectedUpdate = yield* projectOperations
          .update(
            UpdateProjectCommand.make({
              input: {
                id: projectWithoutClient.id,
                patch: {
                  clientId: workspaceClient.id,
                  name: ProjectName.make("Should not persist"),
                },
              },
            })
          )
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
          UpdateProjectCommand.make({
            input: {
              id: projectWithClient.id,
              patch: {
                name: ProjectName.make("Renamed"),
              },
            },
          })
        );

        expect(renamed.clientId).toBe(workspaceClient.id);

        const unchanged = yield* projectOperations.update(
          UpdateProjectCommand.make({
            input: {
              id: projectWithClient.id,
              patch: {
                clientId: workspaceClient.id,
              },
            },
          })
        );

        expect(unchanged.clientId).toBe(workspaceClient.id);
        yield* projectOperations.update(
          UpdateProjectCommand.make({
            input: {
              id: projectWithClient.id,
              patch: {
                clientId: null,
              },
            },
          })
        );
        expect(
          (yield* projectQueries.getById(projectWithClient.id)).clientId
        ).toBeNull();
        yield* clientOperations.unarchive(
          UnarchiveClientCommand.make({ input: { id: workspaceClient.id } })
        );
        yield* projectOperations.update(
          UpdateProjectCommand.make({
            input: {
              id: projectWithoutClient.id,
              patch: {
                clientId: workspaceClient.id,
              },
            },
          })
        );
        expect(
          (yield* projectQueries.getById(projectWithoutClient.id)).clientId
        ).toBe(workspaceClient.id);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "treats other-Workspace and missing clients as unavailable for assignment, archive, and unarchive",
    () =>
      Effect.gen(function* () {
        const { ownerMember, otherWorkspaceArchivedClient } = yield* setup;

        const database = yield* Database;

        const clientOperations = yield* ClientOperations.pipe(
          asMember(ownerMember)
        );

        const projectOperations = yield* ProjectOperations.pipe(
          asMember(ownerMember)
        );

        const missingId = ClientId.make(generateUuid());

        for (const id of [otherWorkspaceArchivedClient.id, missingId]) {
          expect(
            yield* clientOperations
              .archive(
                ArchiveClientCommand.make({
                  input: {
                    id,
                    archivedAt: DateTime.makeUnsafe("2026-10-01T09:00:00Z"),
                  },
                })
              )
              .pipe(Effect.flip)
          ).toStrictEqual(new ClientNotFoundError({ clientId: id }));
          expect(
            yield* clientOperations
              .unarchive(UnarchiveClientCommand.make({ input: { id } }))
              .pipe(Effect.flip)
          ).toStrictEqual(new ClientNotFoundError({ clientId: id }));
          expect(
            yield* projectOperations
              .create(
                CreateProjectCommand.make(
                  yield* CreateProjectCommand.makeEffect({
                    input: {
                      name: ProjectName.make("Invalid"),
                      clientId: id,
                    },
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
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("deletes only clients without projects", () =>
    Effect.gen(function* () {
      const { workspace, ownerMember, workspaceClient } = yield* setup;

      const clientOperations = yield* ClientOperations.pipe(
        asMember(ownerMember)
      );

      const clientQueries = yield* ClientQueries.pipe(asMember(ownerMember));
      const unusedClient = yield* seedClient({ workspace, name: "Unused" });

      expect(
        yield* clientOperations
          .delete(
            DeleteClientCommand.make({ input: { id: workspaceClient.id } })
          )
          .pipe(Effect.flip)
      ).toStrictEqual(new ClientInUseError({ clientId: workspaceClient.id }));

      yield* clientOperations.delete(
        DeleteClientCommand.make({ input: { id: unusedClient.id } })
      );

      expect(
        (yield* clientQueries.list).map((client) => client.id)
      ).toStrictEqual([workspaceClient.id]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
