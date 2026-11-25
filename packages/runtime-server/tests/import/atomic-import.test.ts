import { describe, expect, it } from "@effect/vitest";
import {
  clientLinksTable,
  clientsTable,
  commandLogTable,
  Database,
  projectLinksTable,
  projectsTable,
} from "@recount/db";
import { untilAdvisoryLockWaiters } from "@recount/db/tests/harness/postgres";
import {
  ApplyImportCommand,
  ApplyIntegrationImportCommand,
  ClientImport,
} from "@recount/domain/import";
import {
  ConnectIntegrationCommand,
  DisconnectIntegrationCommand,
  IntegrationNotFoundError,
} from "@recount/domain/integration";
import { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import { Effect, Exit, Fiber, Latch, Layer, Redacted } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { LinearApiClient } from "#capabilities/connector/adapters";
import { Encryption } from "#encryption";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ImportOperations } from "../../src/capabilities/import/import-operations.ts";
import { IntegrationOperations } from "../../src/capabilities/integration/integration-operations.ts";
import { ProjectQueries } from "../../src/capabilities/project/project-queries.ts";
import {
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
  postgresRuntimeTestLayer,
} from "../harness/runtime.ts";

const testEncryptionLayer = Encryption.layer({
  key: Redacted.make("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="),
});

describe("Atomic imports", () => {
  it.effect(
    "rolls back every Client, Project, Link, and Command Log entry as a defect when an Import fails midway",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const duplicateMidwayFloatLayer = Layer.succeed(
          HttpClient.HttpClient,
          HttpClient.make((request, url) =>
            Effect.succeed(
              HttpClientResponse.fromWeb(
                request,
                Response.json(
                  url.pathname === "/v3/projects"
                    ? [
                        {
                          project_id: 1001,
                          name: "First Project",
                          client_id: 1,
                          active: 1,
                        },
                        {
                          project_id: 1001,
                          name: "Duplicate External Id",
                          client_id: 1,
                          active: 1,
                        },
                      ]
                    : [{ client_id: 1, name: "Acme" }],
                  { headers: { "X-Pagination-Page-Count": "1" } }
                )
              )
            )
          )
        );

        const exit = yield* ImportOperations.pipe(
          asWorkspaceMember(owner),
          Effect.flatMap((importOperations) =>
            importOperations.apply(
              ApplyImportCommand.make({
                credentials: {
                  provider: "float",
                  secrets: { apiKey: Redacted.make("float-token") },
                },
                externalProjectIds: [ExternalProjectId.make("1001")],
                clients: {
                  [ExternalClientId.make("1")]: ClientImport.cases.Create.make(
                    {}
                  ),
                },
              })
            )
          ),
          Effect.provide(duplicateMidwayFloatLayer),
          Effect.exit
        );

        expect(Exit.hasDies(exit)).toBe(true);

        const storedClients = yield* database.drizzle
          .select()
          .from(clientsTable)
          .execute();

        const storedClientLinks = yield* database.drizzle
          .select()
          .from(clientLinksTable)
          .execute();

        const storedProjects = yield* database.drizzle
          .select()
          .from(projectsTable)
          .execute();

        const storedProjectLinks = yield* database.drizzle
          .select()
          .from(projectLinksTable)
          .execute();

        const storedLogs = yield* database.drizzle
          .select()
          .from(commandLogTable)
          .execute();

        expect(storedClients).toStrictEqual([]);
        expect(storedClientLinks).toStrictEqual([]);
        expect(storedProjects).toStrictEqual([]);
        expect(storedProjectLinks).toStrictEqual([]);
        expect(storedLogs).toStrictEqual([]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.live(
    "refuses ApplyIntegrationImport with IntegrationNotFoundError when the Integration is disconnected before entering the transaction",
    () =>
      Effect.gen(function* () {
        const readStarted = yield* Latch.make();
        const allowReadFinish = yield* Latch.make();

        const linearLayer = Layer.succeed(
          LinearApiClient,
          LinearApiClient.of(() => ({
            getOrganization: Effect.succeed({ id: "linear-org-1" }),
            listActiveProjects: readStarted.open.pipe(
              Effect.andThen(allowReadFinish.await),
              Effect.as([
                {
                  id: "lin-p1",
                  name: "Roadmap",
                  color: "#3b82f6",
                  description: "",
                },
              ])
            ),
          }))
        );

        return yield* Effect.gen(function* () {
          const workspace = yield* seedWorkspace();

          const owner = yield* seedUserWithWorkspaceMembership({
            workspace,
            role: "owner",
          });

          const integrationOperations = yield* IntegrationOperations.pipe(
            asWorkspaceMember(owner)
          );

          const importOperations = yield* ImportOperations.pipe(
            asWorkspaceMember(owner)
          );

          const projectQueries = yield* ProjectQueries.pipe(
            asWorkspaceMember(owner)
          );

          const integration = yield* integrationOperations.connect(
            ConnectIntegrationCommand.make({
              credentials: {
                provider: "linear",
                secrets: { apiKey: Redacted.make("linear-token") },
              },
            })
          );

          const inFlightImport = yield* Effect.forkScoped(
            importOperations.applyIntegration(
              ApplyIntegrationImportCommand.make({
                integrationId: integration.id,
              })
            )
          );

          yield* readStarted.await;

          yield* integrationOperations.disconnect(
            DisconnectIntegrationCommand.make({
              integrationId: integration.id,
            })
          );

          yield* untilAdvisoryLockWaiters(0);
          yield* allowReadFinish.open;

          const error = yield* Fiber.join(inFlightImport).pipe(Effect.flip);
          expect(error).toStrictEqual(
            new IntegrationNotFoundError({ integrationId: integration.id })
          );
          expect(yield* projectQueries.list).toStrictEqual([]);
        }).pipe(
          Effect.scoped,
          Effect.provide([
            postgresRuntimeTestLayer,
            testEncryptionLayer,
            linearLayer,
          ])
        );
      })
  );
});
