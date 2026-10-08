import { assert, describe, it } from "@effect/vitest";
import { Database, clientsTable, projectsTable } from "@recount/db";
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

import { ClientQueries } from "../../src/modules/client/client-queries.ts";
import { ClientRepositoryLayer } from "../../src/modules/client/client-repository.ts";
import { ProjectQueries } from "../../src/modules/project/project-queries.ts";
import { ProjectRepositoryLayer } from "../../src/modules/project/project-repository.ts";
import { makeWorkspaceFixture } from "../fixtures/workspace.ts";
import { workspaceTestLayer } from "../harness/workspace.ts";

const workspace = makeWorkspaceFixture();

const otherWorkspace = makeWorkspaceFixture();

const testLayer = Layer.mergeAll(
  ClientOperations.layer,
  ProjectOperations.layer,
  ClientQueries.layer,
  ProjectQueries.layer
).pipe(
  Layer.provide(Layer.mergeAll(ClientRepositoryLayer, ProjectRepositoryLayer)),
  Layer.provideMerge(workspaceTestLayer(workspace, otherWorkspace))
);

const setup = Effect.gen(function* () {
  const database = yield* Database;
  const clients = yield* ClientOperations;
  const projects = yield* ProjectOperations;

  const client = yield* clients.create(
    Client.make({
      id: ClientId.make(generateUUID()),
      name: ClientName.make("Acme"),
    })
  );

  return { database, clients, projects, client };
});

describe("client archival and project assignment", () => {
  it.effect("rolls back nested client and project workflows together", () =>
    Effect.gen(function* () {
      const { clients, projects, client } = yield* setup;
      const transaction = yield* Transaction;
      const clientQueries = yield* ClientQueries;
      const projectQueries = yield* ProjectQueries;

      const error = yield* transaction
        .run(
          Effect.gen(function* () {
            const created = yield* clients.create(
              Client.make({
                id: ClientId.make(generateUUID()),
                name: ClientName.make("Rolled back"),
              })
            );

            yield* projects.create(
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

      assert.strictEqual(error, "abort outer workflow");
      assert.deepStrictEqual(yield* clientQueries.list, [client]);
      assert.deepStrictEqual(yield* projectQueries.list, []);
    }).pipe(Effect.provide(testLayer))
  );

  it.effect("enforces the project's client workspace in the database", () =>
    Effect.gen(function* () {
      const { database, client } = yield* setup;

      const rejected = yield* database.drizzle
        .insert(projectsTable)
        .values({
          workspaceId: otherWorkspace.actor.workspaceId,
          clientId: client.id,
          name: "Foreign link",
        })
        .execute()
        .pipe(Effect.exit);

      assert.strictEqual(rejected._tag, "Failure");

      const [project] = yield* database.drizzle
        .insert(projectsTable)
        .values({
          workspaceId: workspace.actor.workspaceId,
          clientId: client.id,
          name: "Local link",
        })
        .returning()
        .execute();

      assert.strictEqual(project?.clientId, client.id);
    }).pipe(Effect.provide(testLayer))
  );

  it.effect(
    "persists archive/unarchive, preserves the first archive time, and exposes archived clients in reads",
    () =>
      Effect.gen(function* () {
        const { clients, client } = yield* setup;
        const queries = yield* ClientQueries;
        assert.isNull(client.archivedAt);

        const archived = yield* clients.archive(client.id);

        assert.isNotNull(archived.archivedAt);

        yield* TestClock.adjust("1 minute");

        const repeated = yield* clients.archive(client.id);

        assert.deepStrictEqual(repeated.archivedAt, archived.archivedAt);
        assert.deepStrictEqual(
          (yield* queries.get(client.id)).archivedAt,
          archived.archivedAt
        );
        assert.deepStrictEqual(
          (yield* queries.list).map((entry) => entry.id),
          [client.id]
        );

        const unarchived = yield* clients.unarchive(client.id);

        assert.isNull(unarchived.archivedAt);
        assert.isNull((yield* queries.get(client.id)).archivedAt);
        assert.isNull((yield* clients.unarchive(client.id)).archivedAt);
      }).pipe(Effect.provide(testLayer))
  );

  it.effect(
    "rejects new archived-client assignments, preserves existing links, and permits reassignment after unarchive",
    () =>
      Effect.gen(function* () {
        const { clients, projects, client } = yield* setup;
        const queries = yield* ProjectQueries;

        const linked = yield* projects.create(
          Project.make(
            yield* CreateProjectCommand.makeEffect({
              name: ProjectName.make("Linked"),
              clientId: client.id,
            })
          )
        );

        const unlinked = yield* projects.create(
          Project.make(
            yield* CreateProjectCommand.makeEffect({
              name: ProjectName.make("Unlinked"),
            })
          )
        );

        yield* clients.archive(client.id);

        const rejectedCreate = yield* projects
          .create(
            Project.make(
              yield* CreateProjectCommand.makeEffect({
                name: ProjectName.make("Rejected"),
                clientId: client.id,
              })
            )
          )
          .pipe(Effect.flip);

        assert.deepStrictEqual(
          rejectedCreate,
          new ClientNotAssignableError({ clientId: client.id })
        );

        const rejectedDerived = yield* projects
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

        assert.deepStrictEqual(
          rejectedDerived,
          new ClientNotAssignableError({ clientId: client.id })
        );

        const rejectedUpdate = yield* projects
          .update(unlinked.id, {
            clientId: client.id,
            name: ProjectName.make("Should not persist"),
          })
          .pipe(Effect.flip);

        assert.deepStrictEqual(
          rejectedUpdate,
          new ClientNotAssignableError({ clientId: client.id })
        );
        assert.lengthOf(yield* queries.list, 2);
        assert.isNull((yield* queries.get(unlinked.id)).clientId);
        assert.strictEqual((yield* queries.get(unlinked.id)).name, "Unlinked");

        const renamed = yield* projects.update(linked.id, {
          name: ProjectName.make("Renamed"),
        });

        assert.strictEqual(renamed.clientId, client.id);

        const unchanged = yield* projects.update(linked.id, {
          clientId: client.id,
        });

        assert.strictEqual(unchanged.clientId, client.id);
        yield* projects.update(linked.id, { clientId: null });
        assert.isNull((yield* queries.get(linked.id)).clientId);
        yield* clients.unarchive(client.id);
        yield* projects.update(unlinked.id, { clientId: client.id });
        assert.strictEqual(
          (yield* queries.get(unlinked.id)).clientId,
          client.id
        );
      }).pipe(Effect.provide(testLayer))
  );

  it.effect(
    "treats foreign-workspace and missing clients as unavailable for assignment, archive, and unarchive",
    () =>
      Effect.gen(function* () {
        const { database, clients, projects } = yield* setup;
        const foreignId = ClientId.make(generateUUID());
        const missingId = ClientId.make(generateUUID());
        yield* database.drizzle
          .insert(clientsTable)
          .values({
            id: foreignId,
            workspaceId: otherWorkspace.actor.workspaceId,
            name: "Foreign",
            archivedAt: DateTime.toDateUtc(yield* DateTime.now),
          })
          .execute();

        for (const id of [foreignId, missingId]) {
          assert.deepStrictEqual(
            yield* clients.archive(id).pipe(Effect.flip),
            new ClientNotFoundError({ clientId: id })
          );
          assert.deepStrictEqual(
            yield* clients.unarchive(id).pipe(Effect.flip),
            new ClientNotFoundError({ clientId: id })
          );
          assert.deepStrictEqual(
            yield* projects
              .create(
                Project.make(
                  yield* CreateProjectCommand.makeEffect({
                    name: ProjectName.make("Invalid"),
                    clientId: id,
                  })
                )
              )
              .pipe(Effect.flip),
            new ClientNotFoundError({ clientId: id })
          );
        }
      }).pipe(Effect.provide(testLayer))
  );
});
