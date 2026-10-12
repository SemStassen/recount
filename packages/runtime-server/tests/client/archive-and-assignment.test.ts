import { describe, expect, it } from "@effect/vitest";
import { Database, clientsTable, projectsTable } from "@recount/db";
import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import {
  ClientId,
  HexColor,
  ProjectId,
  Transaction,
  generateUUID,
} from "@recount/kernel";
import {
  Client,
  ClientName,
  ClientNotFoundError,
} from "@recount/modules/client";
import { ClientOperations } from "@recount/modules/client/composition";
import {
  ClientNotAssignableError,
  CreateProjectCommand,
  Project,
  ProjectName,
} from "@recount/modules/project";
import { ProjectOperations } from "@recount/modules/project/composition";
import { DateTime, Effect, Layer } from "effect";
import { TestClock } from "effect/testing";

import { ClientLookupRepositoryLayer } from "../../src/modules/client/client-lookup-repository.server.ts";
import { ClientQueries } from "../../src/modules/client/client-queries.ts";
import { ClientRepositoryLayer } from "../../src/modules/client/client-repository.server.ts";
import { ProjectLookupRepositoryLayer } from "../../src/modules/project/project-lookup-repository.server.ts";
import { ProjectQueries } from "../../src/modules/project/project-queries.ts";
import { ProjectRepositoryLayer } from "../../src/modules/project/project-repository.server.ts";
import {
  makeUserFixture,
  makeWorkspaceFixture,
  makeWorkspaceMemberFixture,
} from "../fixtures/workspace.ts";
import { makeRuntimeTestHarness } from "../harness/runtime.ts";

const workspace = makeWorkspaceFixture();

const otherWorkspace = makeWorkspaceFixture();

const member = makeWorkspaceMemberFixture({
  workspace,
  user: makeUserFixture(),
  role: "owner",
});

const harness = makeRuntimeTestHarness({
  database: pgliteDatabaseLayer,
  workspaces: [{ workspace, members: [member] }, { workspace: otherWorkspace }],
  services: Layer.mergeAll(
    ClientOperations.layer,
    ProjectOperations.layer,
    ClientQueries.layer,
    ProjectQueries.layer
  ).pipe(
    Layer.provide(
      Layer.mergeAll(
        ClientRepositoryLayer,
        ClientLookupRepositoryLayer,
        ProjectRepositoryLayer,
        ProjectLookupRepositoryLayer
      )
    )
  ),
});

const setup = Effect.gen(function* () {
  const database = yield* Database;
  const clientOperations = yield* ClientOperations;
  const projectOperations = yield* ProjectOperations;

  const client = yield* clientOperations.create(
    Client.make({
      id: ClientId.make(generateUUID()),
      name: ClientName.make("Acme"),
    })
  );

  return {
    database,
    clientOperations,
    projectOperations,
    client,
  };
});

describe("client archival and project assignment", () => {
  it.effect("rolls back nested client and project workflows together", () =>
    Effect.gen(function* () {
      const { clientOperations, projectOperations, client } = yield* setup;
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
      expect(yield* clientQueries.list).toStrictEqual([client]);
      expect(yield* projectQueries.list).toStrictEqual([]);
    }).pipe(harness.as(member), Effect.provide(harness.layer))
  );

  it.effect("enforces the project's client workspace in the database", () =>
    Effect.gen(function* () {
      const { database, client } = yield* setup;

      const rejected = yield* database.drizzle
        .insert(projectsTable)
        .values({
          workspaceId: otherWorkspace.id,
          clientId: client.id,
          name: "Foreign link",
        })
        .execute()
        .pipe(Effect.exit);

      expect(rejected._tag).toBe("Failure");

      const [project] = yield* database.drizzle
        .insert(projectsTable)
        .values({
          workspaceId: workspace.id,
          clientId: client.id,
          name: "Local link",
        })
        .returning()
        .execute();

      expect(project?.clientId).toBe(client.id);
    }).pipe(harness.as(member), Effect.provide(harness.layer))
  );

  it.effect(
    "persists archive/unarchive, preserves the first archive time, and exposes archived clients in reads",
    () =>
      Effect.gen(function* () {
        const { clientOperations, client } = yield* setup;
        const clientQueries = yield* ClientQueries;
        expect(client.archivedAt).toBeNull();

        const archived = yield* clientOperations.archive(client.id);

        expect(archived.archivedAt).not.toBeNull();

        yield* TestClock.adjust("1 minute");

        const repeated = yield* clientOperations.archive(client.id);

        expect(repeated.archivedAt).toStrictEqual(archived.archivedAt);
        expect(
          (yield* clientQueries.getById(client.id)).archivedAt
        ).toStrictEqual(archived.archivedAt);
        expect(
          (yield* clientQueries.list).map((entry) => entry.id)
        ).toStrictEqual([client.id]);

        const unarchived = yield* clientOperations.unarchive(client.id);

        expect(unarchived.archivedAt).toBeNull();
        expect((yield* clientQueries.getById(client.id)).archivedAt).toBeNull();
        expect(
          (yield* clientOperations.unarchive(client.id)).archivedAt
        ).toBeNull();
      }).pipe(harness.as(member), Effect.provide(harness.layer))
  );

  it.effect(
    "rejects new archived-client assignments, preserves existing links, and permits reassignment after unarchive",
    () =>
      Effect.gen(function* () {
        const { clientOperations, projectOperations, client } = yield* setup;
        const projectQueries = yield* ProjectQueries;

        const linked = yield* projectOperations.create(
          Project.make(
            yield* CreateProjectCommand.makeEffect({
              name: ProjectName.make("Linked"),
              clientId: client.id,
            })
          )
        );

        const unlinked = yield* projectOperations.create(
          Project.make(
            yield* CreateProjectCommand.makeEffect({
              name: ProjectName.make("Unlinked"),
            })
          )
        );

        yield* clientOperations.archive(client.id);

        const rejectedCreate = yield* projectOperations
          .create(
            Project.make(
              yield* CreateProjectCommand.makeEffect({
                name: ProjectName.make("Rejected"),
                clientId: client.id,
              })
            )
          )
          .pipe(Effect.flip);

        expect(rejectedCreate).toStrictEqual(
          new ClientNotAssignableError({ clientId: client.id })
        );

        const rejectedDerived = yield* projectOperations
          .create(
            Project.make({
              isBillable: false,
              color: HexColor.make("#ffffff"),
              id: ProjectId.make(generateUUID()),
              name: ProjectName.make("Derived"),
              clientId: client.id,
              summary: "",
            })
          )
          .pipe(Effect.flip);

        expect(rejectedDerived).toStrictEqual(
          new ClientNotAssignableError({ clientId: client.id })
        );

        const rejectedUpdate = yield* projectOperations
          .update(unlinked.id, {
            clientId: client.id,
            name: ProjectName.make("Should not persist"),
          })
          .pipe(Effect.flip);

        expect(rejectedUpdate).toStrictEqual(
          new ClientNotAssignableError({ clientId: client.id })
        );
        expect(yield* projectQueries.list).toHaveLength(2);
        expect(
          (yield* projectQueries.getById(unlinked.id)).clientId
        ).toBeNull();
        expect((yield* projectQueries.getById(unlinked.id)).name).toBe(
          "Unlinked"
        );

        const renamed = yield* projectOperations.update(linked.id, {
          name: ProjectName.make("Renamed"),
        });

        expect(renamed.clientId).toBe(client.id);

        const unchanged = yield* projectOperations.update(linked.id, {
          clientId: client.id,
        });

        expect(unchanged.clientId).toBe(client.id);
        yield* projectOperations.update(linked.id, {
          clientId: null,
        });
        expect((yield* projectQueries.getById(linked.id)).clientId).toBeNull();
        yield* clientOperations.unarchive(client.id);
        yield* projectOperations.update(unlinked.id, {
          clientId: client.id,
        });
        expect((yield* projectQueries.getById(unlinked.id)).clientId).toBe(
          client.id
        );
      }).pipe(harness.as(member), Effect.provide(harness.layer))
  );

  it.effect(
    "treats foreign-workspace and missing clients as unavailable for assignment, archive, and unarchive",
    () =>
      Effect.gen(function* () {
        const { database, clientOperations, projectOperations } = yield* setup;
        const foreignId = ClientId.make(generateUUID());
        const missingId = ClientId.make(generateUUID());
        yield* database.drizzle
          .insert(clientsTable)
          .values({
            id: foreignId,
            workspaceId: otherWorkspace.id,
            name: "Foreign",
            archivedAt: DateTime.toDateUtc(yield* DateTime.now),
          })
          .execute();

        for (const id of [foreignId, missingId]) {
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
      }).pipe(harness.as(member), Effect.provide(harness.layer))
  );
});
