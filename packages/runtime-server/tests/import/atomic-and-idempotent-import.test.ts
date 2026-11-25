import { describe, expect, it } from "@effect/vitest";
import {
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

const projectCount = 125;

const largeFloatHttpClientLayer = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request, url) =>
    Effect.succeed(
      HttpClientResponse.fromWeb(
        request,
        Response.json(
          url.pathname === "/v3/projects"
            ? Array.from({ length: projectCount }, (_, index) => ({
                project_id: 1000 + index,
                name: `Project ${index + 1}`,
                client_id: 1,
                active: 1,
              }))
            : [{ client_id: 1, name: "Acme" }],
          { headers: { "X-Pagination-Page-Count": "1" } }
        )
      )
    )
  )
);

const testEncryptionLayer = Encryption.layer({
  key: Redacted.make("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="),
});

describe("Atomic and idempotent imports", () => {
  it.effect(
    "commits more than 100 imported Projects atomically and is idempotent when retried",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const importOperations = yield* ImportOperations.pipe(
          asWorkspaceMember(owner)
        );

        const projectQueries = yield* ProjectQueries.pipe(
          asWorkspaceMember(owner)
        );

        const command = ApplyImportCommand.make({
          credentials: {
            provider: "float",
            secrets: { apiKey: Redacted.make("float-token") },
          },
          externalProjectIds: Array.from({ length: projectCount }, (_, index) =>
            ExternalProjectId.make(String(1000 + index))
          ),
          clients: {
            [ExternalClientId.make("1")]: ClientImport.cases.Create.make({}),
          },
        });

        const firstResult = yield* importOperations.apply(command);
        expect(firstResult).toStrictEqual({ imported: projectCount });

        const storedProjects = yield* projectQueries.list;
        expect(storedProjects).toHaveLength(projectCount);

        const retryResult = yield* importOperations.apply(command);
        expect(retryResult).toStrictEqual({ imported: 0 });
        expect(yield* projectQueries.list).toHaveLength(projectCount);
      }).pipe(
        Effect.provide([pgliteRuntimeTestLayer, largeFloatHttpClientLayer])
      )
  );

  it.effect(
    "rolls back every Client, Project, Link, and Command Log entry when an Import fails midway",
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

        expect(Exit.isFailure(exit)).toBe(true);

        const storedClients = yield* database.drizzle
          .select()
          .from(clientsTable)
          .execute();

        const storedLogs = yield* database.drizzle
          .select()
          .from(commandLogTable)
          .execute();

        const storedProjects = yield* database.drizzle
          .select()
          .from(projectsTable)
          .execute();

        expect(storedClients).toStrictEqual([]);
        expect(storedLogs).toStrictEqual([]);
        expect(storedProjects).toStrictEqual([]);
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

  it.live(
    "leaves no orphan Projects or unapplied Command Log entries when two >100-project Imports run concurrently",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const firstImportOperations = yield* ImportOperations.pipe(
          asWorkspaceMember(owner)
        );

        const secondImportOperations = yield* ImportOperations.pipe(
          asWorkspaceMember(owner)
        );

        const projectQueries = yield* ProjectQueries.pipe(
          asWorkspaceMember(owner)
        );

        const makeCommand = () =>
          ApplyImportCommand.make({
            credentials: {
              provider: "float",
              secrets: { apiKey: Redacted.make("float-token") },
            },
            externalProjectIds: Array.from(
              { length: projectCount },
              (_, index) => ExternalProjectId.make(String(1000 + index))
            ),
            clients: {
              [ExternalClientId.make("1")]: ClientImport.cases.Create.make({}),
            },
          });

        const [firstResult, secondResult] = yield* Effect.all(
          [
            firstImportOperations.apply(makeCommand()),
            secondImportOperations.apply(makeCommand()),
          ],
          { concurrency: 2 }
        );

        expect(firstResult.imported + secondResult.imported).toBe(projectCount);
        expect(yield* projectQueries.list).toHaveLength(projectCount);

        const loggedCommands = yield* database.drizzle
          .select()
          .from(commandLogTable)
          .execute();

        const createClientLogs = loggedCommands.filter(
          (row) => row.tag === "client/CreateClient"
        );

        const createProjectLogs = loggedCommands.filter(
          (row) => row.tag === "project/CreateProject"
        );

        const storedLinks = yield* database.drizzle
          .select()
          .from(projectLinksTable)
          .execute();

        expect(createClientLogs).toHaveLength(1);
        expect(createProjectLogs).toHaveLength(projectCount);
        expect(storedLinks).toHaveLength(projectCount);
      }).pipe(
        Effect.scoped,
        Effect.provide([postgresRuntimeTestLayer, largeFloatHttpClientLayer])
      )
  );
});
