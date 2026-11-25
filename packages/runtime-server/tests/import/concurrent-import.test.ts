import { describe, expect, it } from "@effect/vitest";
import { commandLogTable, Database } from "@recount/db";
import { untilAdvisoryLockWaiters } from "@recount/db/tests/harness/postgres";
import { ApplyImportCommand, ClientImport } from "@recount/domain/import";
import { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import { Effect, Fiber, Latch, Layer, Redacted } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { NestedCommandDispatcher } from "#sync";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ClientQueries } from "../../src/capabilities/client/client-queries.ts";
import { ImportOperations } from "../../src/capabilities/import/import-operations.ts";
import { ProjectQueries } from "../../src/capabilities/project/project-queries.ts";
import {
  asWorkspaceMember,
  postgresRuntimeTestLayer,
} from "../harness/runtime.ts";

// All three Float projects belong to one Float client, and project 102 is selected by both Imports.
const floatHttpClientLayer = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request, url) =>
    Effect.succeed(
      HttpClientResponse.fromWeb(
        request,
        Response.json(
          url.pathname === "/v3/projects"
            ? [
                { project_id: 101, name: "Acme website", client_id: 1 },
                { project_id: 102, name: "Acme app", client_id: 1 },
                { project_id: 103, name: "Acme docs", client_id: 1 },
              ]
            : [{ client_id: 1, name: "Acme" }],
          { headers: { "X-Pagination-Page-Count": "1" } }
        )
      )
    )
  )
);

describe("Concurrent Float imports", () => {
  // Live clock: the lock check below polls Postgres on a real schedule.
  it.live(
    "wait for each other and import shared Clients and overlapping Projects once",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();

        const ownerWorkspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const importProjects = (externalProjectIds: ReadonlyArray<string>) =>
          ImportOperations.pipe(
            asWorkspaceMember(ownerWorkspaceMember),
            Effect.flatMap((importOperations) =>
              importOperations.apply(
                ApplyImportCommand.make({
                  credentials: {
                    provider: "float",
                    secrets: { apiKey: Redacted.make("float-token") },
                  },
                  externalProjectIds: externalProjectIds.map((id) =>
                    ExternalProjectId.make(id)
                  ),
                  clients: {
                    [ExternalClientId.make("1")]:
                      ClientImport.cases.Create.make({}),
                  },
                })
              )
            )
          );

        const lockHeld = yield* Latch.make();
        const releaseLock = yield* Latch.make();

        // Hold the Workspace's write order, so that both Imports must be waiting before either one reads its links.
        const lockHolder = yield* Effect.forkScoped(
          NestedCommandDispatcher.pipe(
            Effect.flatMap((nestedCommandDispatcher) =>
              nestedCommandDispatcher.withTransaction(ApplyImportCommand, () =>
                lockHeld.open.pipe(Effect.andThen(releaseLock.await))
              )
            ),
            asWorkspaceMember(ownerWorkspaceMember)
          )
        );

        yield* lockHeld.await;

        const imports = yield* Effect.forkScoped(
          Effect.all(
            [importProjects(["101", "102"]), importProjects(["102", "103"])],
            { concurrency: "unbounded" }
          )
        );

        yield* untilAdvisoryLockWaiters(2);

        yield* releaseLock.open;
        yield* Fiber.join(lockHolder);

        const [firstResult, secondResult] = yield* Fiber.join(imports);
        expect(firstResult.imported + secondResult.imported).toBe(3);

        const clientQueries = yield* ClientQueries.pipe(
          asWorkspaceMember(ownerWorkspaceMember)
        );

        const projectQueries = yield* ProjectQueries.pipe(
          asWorkspaceMember(ownerWorkspaceMember)
        );

        expect(
          (yield* clientQueries.list).map((client) => client.name)
        ).toStrictEqual(["Acme"]);

        expect(
          (yield* projectQueries.list).map((project) => project.name).toSorted()
        ).toStrictEqual(["Acme app", "Acme docs", "Acme website"]);

        const loggedTags = (yield* database.drizzle
          .select()
          .from(commandLogTable)
          .execute())
          .map((row) => row.tag)
          .toSorted();

        expect(loggedTags).toStrictEqual([
          "client/CreateClient",
          "project/CreateProject",
          "project/CreateProject",
          "project/CreateProject",
        ]);
      }).pipe(
        Effect.scoped,
        Effect.provide([postgresRuntimeTestLayer, floatHttpClientLayer])
      )
  );
});
