import { describe, expect, it } from "@effect/vitest";
import { Database, clientsTable, projectsTable } from "@recount/db";
import {
  ClientInUseError,
  ClientName,
  ClientNotFoundError,
  ArchiveClientCommand,
  CreateClientCommand,
  DeleteClientCommand,
  UnarchiveClientCommand,
} from "@recount/domain/client";
import {
  ClientNotAssignableError,
  CreateProjectCommand,
  ProjectName,
  UpdateProjectCommand,
} from "@recount/domain/project";
import {
  ClientId,
  HexColor,
  ProjectId,
  generateUuid,
  Transaction,
} from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Cause, DateTime, Effect, Exit } from "effect";

import { CommandDispatcher } from "#sync";

import { seedClient } from "../../seed/client.ts";
import { seedProject } from "../../seed/project.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ClientQueries } from "../../src/capabilities/client/client-queries.ts";
import { ApplyImportCommand } from "../../src/capabilities/import/index.ts";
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
  it.effect("rolls back the Commands of a failed outer Command together", () =>
    Effect.gen(function* () {
      const {
        ownerMember,
        workspaceClient,
        projectWithClient,
        projectWithoutClient,
      } = yield* setup;

      const commandDispatcher = yield* CommandDispatcher.pipe(
        asMember(ownerMember)
      );

      const clientQueries = yield* ClientQueries.pipe(asMember(ownerMember));
      const projectQueries = yield* ProjectQueries.pipe(asMember(ownerMember));

      const error = yield* commandDispatcher
        .withTransaction(
          ApplyImportCommand,
          Effect.fnUntraced(function* (dispatch) {
            const createClient = CreateClientCommand.make({
              input: {
                id: ClientId.make(generateUuid()),
                name: ClientName.make("Rolled back"),
              },
            });

            yield* dispatch(createClient);

            const input = yield* CreateProjectCommand.makeEffect({
              input: {
                name: ProjectName.make("Rolled back"),
                clientId: createClient.input.id,
              },
            });

            yield* dispatch(input);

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

  it.effect(
    "rolls back every earlier Command when one Command of the work is rejected",
    () =>
      Effect.gen(function* () {
        const { ownerMember, workspaceClient } = yield* setup;

        const commandDispatcher = yield* CommandDispatcher.pipe(
          asMember(ownerMember)
        );

        const clientQueries = yield* ClientQueries.pipe(asMember(ownerMember));

        const exit = yield* commandDispatcher
          .withTransaction(
            ApplyImportCommand,
            Effect.fnUntraced(function* (dispatch) {
              yield* dispatch(
                CreateClientCommand.make({
                  input: {
                    id: ClientId.make(generateUuid()),
                    name: ClientName.make("Rolled back"),
                  },
                })
              );

              const projectWithMissingClient =
                yield* CreateProjectCommand.makeEffect({
                  input: {
                    name: ProjectName.make("Rejected"),
                    clientId: ClientId.make(generateUuid()),
                  },
                });

              yield* dispatch(projectWithMissingClient);
            })
          )
          .pipe(Effect.exit);

        expect(Exit.isFailure(exit) && Cause.hasDies(exit.cause)).toBe(true);
        expect(
          (yield* clientQueries.list).map((client) => client.id)
        ).toStrictEqual([workspaceClient.id]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("enforces the project's client workspace in the database", () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const transaction = yield* Transaction;
      const { workspace, otherWorkspace, workspaceClient } = yield* setup;

      const rejected = yield* transaction
        .withTransaction(otherWorkspace.id)(
          database.drizzle
            .insert(projectsTable)
            .values({
              workspaceId: otherWorkspace.id,
              clientId: workspaceClient.id,
              name: "Cross-workspace link",
            })
            .execute()
        )
        .pipe(Effect.exit);

      expect(
        Exit.isFailure(rejected) && Cause.pretty(rejected.cause)
      ).toContain("ConstraintError");

      const [project] = yield* transaction.withTransaction(workspace.id)(
        database.drizzle
          .insert(projectsTable)
          .values({
            workspaceId: workspace.id,
            clientId: workspaceClient.id,
            name: "Same-workspace link",
          })
          .returning()
          .execute()
      );

      expect(project?.clientId).toBe(workspaceClient.id);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "persists archive/unarchive, preserves the first archive time, and exposes archived clients in reads",
    () =>
      Effect.gen(function* () {
        const { ownerMember, workspaceClient } = yield* setup;

        const commandDispatcher = yield* CommandDispatcher.pipe(
          asMember(ownerMember)
        );

        const clientQueries = yield* ClientQueries.pipe(asMember(ownerMember));

        const firstArchivedAt = DateTime.makeUnsafe("2026-10-01T09:00:00Z");

        yield* commandDispatcher.dispatch(
          ArchiveClientCommand.make({
            input: {
              id: workspaceClient.id,
              archivedAt: firstArchivedAt,
            },
          })
        );

        expect(
          (yield* clientQueries.getById(workspaceClient.id)).archivedAt
        ).toStrictEqual(firstArchivedAt);

        yield* commandDispatcher.dispatch(
          ArchiveClientCommand.make({
            input: {
              id: workspaceClient.id,
              archivedAt: DateTime.makeUnsafe("2026-10-02T09:00:00Z"),
            },
          })
        );

        expect(
          (yield* clientQueries.getById(workspaceClient.id)).archivedAt
        ).toStrictEqual(firstArchivedAt);
        expect(
          (yield* clientQueries.list).map((entry) => entry.id)
        ).toStrictEqual([workspaceClient.id]);

        yield* commandDispatcher.dispatch(
          UnarchiveClientCommand.make({
            input: {
              id: workspaceClient.id,
            },
          })
        );

        expect(
          (yield* clientQueries.getById(workspaceClient.id)).archivedAt
        ).toBeNull();

        yield* commandDispatcher.dispatch(
          UnarchiveClientCommand.make({ input: { id: workspaceClient.id } })
        );

        expect(
          (yield* clientQueries.getById(workspaceClient.id)).archivedAt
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

        const commandDispatcher = yield* CommandDispatcher.pipe(
          asMember(ownerMember)
        );

        const projectQueries = yield* ProjectQueries.pipe(
          asMember(ownerMember)
        );

        yield* commandDispatcher.dispatch(
          ArchiveClientCommand.make({
            input: {
              id: workspaceClient.id,
              archivedAt: DateTime.makeUnsafe("2026-10-01T09:00:00Z"),
            },
          })
        );

        const input = yield* CreateProjectCommand.makeEffect({
          input: {
            name: ProjectName.make("Rejected"),
            clientId: workspaceClient.id,
          },
        });

        const rejectedCreate = yield* commandDispatcher
          .dispatch(CreateProjectCommand.make(input))
          .pipe(Effect.flip);

        expect(rejectedCreate).toStrictEqual(
          new ClientNotAssignableError({ clientId: workspaceClient.id })
        );

        const rejectedDerived = yield* commandDispatcher
          .dispatch(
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

        const rejectedUpdate = yield* commandDispatcher
          .dispatch(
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
        const projects = yield* projectQueries.list;
        expect(projects).toHaveLength(2);
        expect(
          (yield* projectQueries.getById(projectWithoutClient.id)).clientId
        ).toBeNull();
        expect(
          (yield* projectQueries.getById(projectWithoutClient.id)).name
        ).toBe("Project without client");

        yield* commandDispatcher.dispatch(
          UpdateProjectCommand.make({
            input: {
              id: projectWithClient.id,
              patch: {
                name: ProjectName.make("Renamed"),
              },
            },
          })
        );

        const project = yield* projectQueries.getById(projectWithClient.id);
        expect(project).toMatchObject({
          name: "Renamed",
          clientId: workspaceClient.id,
        });

        yield* commandDispatcher.dispatch(
          UpdateProjectCommand.make({
            input: {
              id: projectWithClient.id,
              patch: {
                clientId: workspaceClient.id,
              },
            },
          })
        );

        expect(
          (yield* projectQueries.getById(projectWithClient.id)).clientId
        ).toBe(workspaceClient.id);
        yield* commandDispatcher.dispatch(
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
        yield* commandDispatcher.dispatch(
          UnarchiveClientCommand.make({ input: { id: workspaceClient.id } })
        );
        yield* commandDispatcher.dispatch(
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

        const commandDispatcher = yield* CommandDispatcher.pipe(
          asMember(ownerMember)
        );

        const missingId = ClientId.make(generateUuid());

        for (const id of [otherWorkspaceArchivedClient.id, missingId]) {
          const archiveError = yield* commandDispatcher
            .dispatch(
              ArchiveClientCommand.make({
                input: {
                  id,
                  archivedAt: DateTime.makeUnsafe("2026-10-01T09:00:00Z"),
                },
              })
            )
            .pipe(Effect.flip);

          expect(archiveError).toStrictEqual(
            new ClientNotFoundError({ clientId: id })
          );

          const unarchiveError = yield* commandDispatcher
            .dispatch(UnarchiveClientCommand.make({ input: { id } }))
            .pipe(Effect.flip);

          expect(unarchiveError).toStrictEqual(
            new ClientNotFoundError({ clientId: id })
          );

          const input = yield* CreateProjectCommand.makeEffect({
            input: {
              name: ProjectName.make("Invalid"),
              clientId: id,
            },
          });

          const createError = yield* commandDispatcher
            .dispatch(CreateProjectCommand.make(input))
            .pipe(Effect.flip);

          expect(createError).toStrictEqual(
            new ClientNotFoundError({ clientId: id })
          );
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

      const commandDispatcher = yield* CommandDispatcher.pipe(
        asMember(ownerMember)
      );

      const clientQueries = yield* ClientQueries.pipe(asMember(ownerMember));
      const unusedClient = yield* seedClient({ workspace, name: "Unused" });

      const deleteError = yield* commandDispatcher
        .dispatch(
          DeleteClientCommand.make({ input: { id: workspaceClient.id } })
        )
        .pipe(Effect.flip);

      expect(deleteError).toStrictEqual(
        new ClientInUseError({ clientId: workspaceClient.id })
      );

      yield* commandDispatcher.dispatch(
        DeleteClientCommand.make({ input: { id: unusedClient.id } })
      );

      expect(
        (yield* clientQueries.list).map((client) => client.id)
      ).toStrictEqual([workspaceClient.id]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
