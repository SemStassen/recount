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
  const acme = yield* seedClient({ workspace, name: "Acme" });

  return {
    workspace,
    otherWorkspace,
    owner: yield* seedWorkspaceMember({ workspace, role: "owner" }),
    acme,
    linked: yield* seedProject({ workspace, client: acme, name: "Linked" }),
    unlinked: yield* seedProject({ workspace, name: "Unlinked" }),
    foreign: yield* seedClient({
      workspace: otherWorkspace,
      name: "Foreign",
      archivedAt: DateTime.makeUnsafe("2026-10-01T09:00:00Z"),
    }),
  };
});

describe("client archival and project assignment", () => {
  it.effect("rolls back nested client and project workflows together", () =>
    Effect.gen(function* () {
      const { owner, acme, linked, unlinked } = yield* setup;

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
        ).toStrictEqual([acme.id]);
        expect(
          (yield* projectQueries.list).map((project) => project.id).toSorted()
        ).toStrictEqual([linked.id, unlinked.id].toSorted());
      }).pipe(asMember(owner));
    }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect("enforces the project's client workspace in the database", () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const { workspace, otherWorkspace, acme } = yield* setup;

      const rejected = yield* database.drizzle
        .insert(projectsTable)
        .values({
          workspaceId: otherWorkspace.id,
          clientId: acme.id,
          name: "Foreign link",
        })
        .execute()
        .pipe(Effect.exit);

      expect(rejected._tag).toBe("Failure");

      const [project] = yield* database.drizzle
        .insert(projectsTable)
        .values({
          workspaceId: workspace.id,
          clientId: acme.id,
          name: "Local link",
        })
        .returning()
        .execute();

      expect(project?.clientId).toBe(acme.id);
    }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect(
    "persists archive/unarchive, preserves the first archive time, and exposes archived clients in reads",
    () =>
      Effect.gen(function* () {
        const { owner, acme } = yield* setup;

        yield* Effect.gen(function* () {
          const clientOperations = yield* ClientOperations;
          const clientQueries = yield* ClientQueries;

          const archived = yield* clientOperations.archive(acme.id);

          expect(archived.archivedAt).not.toBeNull();

          yield* TestClock.adjust("1 minute");

          const repeated = yield* clientOperations.archive(acme.id);

          expect(repeated.archivedAt).toStrictEqual(archived.archivedAt);
          expect(
            (yield* clientQueries.getById(acme.id)).archivedAt
          ).toStrictEqual(archived.archivedAt);
          expect(
            (yield* clientQueries.list).map((entry) => entry.id)
          ).toStrictEqual([acme.id]);

          const unarchived = yield* clientOperations.unarchive(acme.id);

          expect(unarchived.archivedAt).toBeNull();
          expect((yield* clientQueries.getById(acme.id)).archivedAt).toBeNull();
          expect(
            (yield* clientOperations.unarchive(acme.id)).archivedAt
          ).toBeNull();
        }).pipe(asMember(owner));
      }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect(
    "rejects new archived-client assignments, preserves existing links, and permits reassignment after unarchive",
    () =>
      Effect.gen(function* () {
        const { owner, acme, linked, unlinked } = yield* setup;

        yield* Effect.gen(function* () {
          const clientOperations = yield* ClientOperations;
          const projectOperations = yield* ProjectOperations;
          const projectQueries = yield* ProjectQueries;

          yield* clientOperations.archive(acme.id);

          const rejectedCreate = yield* projectOperations
            .create(
              Project.make(
                yield* CreateProjectCommand.makeEffect({
                  name: ProjectName.make("Rejected"),
                  clientId: acme.id,
                })
              )
            )
            .pipe(Effect.flip);

          expect(rejectedCreate).toStrictEqual(
            new ClientNotAssignableError({ clientId: acme.id })
          );

          const rejectedDerived = yield* projectOperations
            .create(
              Project.make({
                isBillable: false,
                color: HexColor.make("#ffffff"),
                id: ProjectId.make(generateUUID()),
                name: ProjectName.make("Derived"),
                clientId: acme.id,
                summary: "",
              })
            )
            .pipe(Effect.flip);

          expect(rejectedDerived).toStrictEqual(
            new ClientNotAssignableError({ clientId: acme.id })
          );

          const rejectedUpdate = yield* projectOperations
            .update(unlinked.id, {
              clientId: acme.id,
              name: ProjectName.make("Should not persist"),
            })
            .pipe(Effect.flip);

          expect(rejectedUpdate).toStrictEqual(
            new ClientNotAssignableError({ clientId: acme.id })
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

          expect(renamed.clientId).toBe(acme.id);

          const unchanged = yield* projectOperations.update(linked.id, {
            clientId: acme.id,
          });

          expect(unchanged.clientId).toBe(acme.id);
          yield* projectOperations.update(linked.id, {
            clientId: null,
          });
          expect(
            (yield* projectQueries.getById(linked.id)).clientId
          ).toBeNull();
          yield* clientOperations.unarchive(acme.id);
          yield* projectOperations.update(unlinked.id, {
            clientId: acme.id,
          });
          expect((yield* projectQueries.getById(unlinked.id)).clientId).toBe(
            acme.id
          );
        }).pipe(asMember(owner));
      }).pipe(Effect.provide(RuntimeTestLayer))
  );

  it.effect(
    "treats foreign-workspace and missing clients as unavailable for assignment, archive, and unarchive",
    () =>
      Effect.gen(function* () {
        const { owner, foreign } = yield* setup;

        yield* Effect.gen(function* () {
          const database = yield* Database;
          const clientOperations = yield* ClientOperations;
          const projectOperations = yield* ProjectOperations;
          const missingId = ClientId.make(generateUUID());

          for (const id of [foreign.id, missingId]) {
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
            .where(eq(clientsTable.id, foreign.id))
            .execute();

          expect(stored?.archivedAt).not.toBeNull();
        }).pipe(asMember(owner));
      }).pipe(Effect.provide(RuntimeTestLayer))
  );
});
