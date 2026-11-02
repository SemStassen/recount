import { describe, expect, it } from "@effect/vitest";
import { commandLogTable, Database } from "@recount/db";
import { ArchiveClientCommand } from "@recount/domain/client";
import { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import { Cause, DateTime, Effect, Exit, Layer, Redacted } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { CommandDispatcher } from "#sync";

import { seedClient } from "../../seed/client.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ClientQueries } from "../../src/capabilities/client/client-queries.ts";
import {
  ApplyImportCommand,
  ClientImport,
} from "../../src/capabilities/integrations/commands.ts";
import { IntegrationOperations } from "../../src/capabilities/integrations/integration-operations.ts";
import { IntegrationQueries } from "../../src/capabilities/integrations/integration-queries.ts";
import { ProviderCredentialsRejectedError } from "../../src/capabilities/integrations/providers/provider.ts";
import { ProjectQueries } from "../../src/capabilities/project/project-queries.ts";
import { Encryption } from "../../src/encryption/encryption.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const floatProjectPages = [
  [
    {
      project_id: 101,
      name: "Acme website",
      client_id: 1,
      color: "3b82f6",
      notes: "Marketing site",
      active: 1,
    },
    { project_id: 102, name: "Globex app", client_id: 2, active: 1 },
  ],
  [
    { project_id: 103, name: "Internal", client_id: null, active: 1 },
    { project_id: 104, name: "Old Acme work", client_id: 1, active: 0 },
  ],
];

const floatClients = [
  { client_id: 1, name: "Acme" },
  { client_id: 2, name: "Globex" },
];

const floatHttpClientLayer = (projectPages: typeof floatProjectPages) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) => {
      const page = Number(url.searchParams.get("page") ?? "1");

      const active = url.searchParams.get("active");

      const [body, pageCount] =
        url.pathname === "/v3/projects"
          ? [
              projectPages[page - 1]?.filter(
                (project) =>
                  active === null || String(project.active) === active
              ),
              projectPages.length,
            ]
          : [floatClients.slice(page - 1, page), floatClients.length];

      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          Response.json(body, {
            headers: { "X-Pagination-Page-Count": String(pageCount) },
          })
        )
      );
    })
  );

const floatStatusHttpClientLayer = (status: number) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.succeed(
        HttpClientResponse.fromWeb(request, new Response(null, { status }))
      )
    )
  );

const testEncryptionLayer = Encryption.layer({
  key: Redacted.make("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="),
});

const setup = Effect.gen(function* () {
  const workspace = yield* seedWorkspace();

  return {
    workspace,
    ownerMember: yield* seedUserWithWorkspaceMembership({
      workspace,
      role: "owner",
    }),
  };
});

describe("Float project import", () => {
  it.effect("imports active Float projects once", () =>
    Effect.gen(function* () {
      const httpClient = yield* HttpClient.HttpClient;
      const requests: Array<string> = [];
      const countedHttpClient = httpClient.pipe(
        HttpClient.tapRequest((request) =>
          Effect.sync(() => {
            requests.push(request.url);
          })
        )
      );
      const { ownerMember } = yield* setup;

      const integrationOperations = yield* IntegrationOperations.pipe(
        asMember(ownerMember),
        Effect.provideService(HttpClient.HttpClient, countedHttpClient)
      );

      const projectQueries = yield* ProjectQueries.pipe(asMember(ownerMember));

      const integrationQueries = yield* IntegrationQueries.pipe(
        asMember(ownerMember),
        Effect.provideService(HttpClient.HttpClient, countedHttpClient)
      );

      const preview = yield* integrationQueries.previewImport(
        "float",
        Redacted.make({ apiKey: "float-token" })
      );

      expect(preview.clients).toHaveLength(2);
      expect(preview.projects).toHaveLength(3);
      expect(requests.filter((url) => url.endsWith("/clients"))).toHaveLength(
        2
      );
      expect(requests.filter((url) => url.endsWith("/projects"))).toHaveLength(
        2
      );
      requests.length = 0;

      const command = yield* ApplyImportCommand.makeEffect({
        provider: "float",
        credentials: Redacted.make({ apiKey: "float-token" }),
        externalProjectIds: ["101", "102", "103"].map((id) =>
          ExternalProjectId.make(id)
        ),
        clients: {
          [ExternalClientId.make("1")]: ClientImport.cases.Create.make({}),
          [ExternalClientId.make("2")]: ClientImport.cases.Create.make({}),
        },
      });

      expect(yield* integrationOperations.applyImport(command)).toStrictEqual({
        imported: 3,
      });

      expect(requests.filter((url) => url.endsWith("/clients"))).toHaveLength(
        2
      );
      expect(requests.filter((url) => url.endsWith("/projects"))).toHaveLength(
        2
      );

      const projectsByName = new Map(
        (yield* projectQueries.list).map((project) => [project.name, project])
      );

      expect(
        [...projectsByName.values()]
          .map(({ name, color, summary, externalProject }) => ({
            name,
            color,
            summary,
            externalProject,
          }))
          .toSorted((a, b) => a.name.localeCompare(b.name))
      ).toStrictEqual([
        {
          name: "Acme website",
          color: "#3b82f6",
          summary: "Marketing site",
          externalProject: { provider: "float" },
        },
        {
          name: "Globex app",
          color: "#ffffff",
          summary: "",
          externalProject: { provider: "float" },
        },
        {
          name: "Internal",
          color: "#ffffff",
          summary: "",
          externalProject: { provider: "float" },
        },
      ]);
    }).pipe(
      Effect.provide(
        Layer.mergeAll(
          pgliteRuntimeTestLayer,
          floatHttpClientLayer(floatProjectPages),
          testEncryptionLayer
        )
      )
    )
  );

  it.effect("writes nothing when a client choice is missing", () =>
    Effect.gen(function* () {
      const { ownerMember } = yield* setup;

      const integrationOperations = yield* IntegrationOperations.pipe(
        asMember(ownerMember)
      );

      const projectQueries = yield* ProjectQueries.pipe(asMember(ownerMember));

      const clientQueries = yield* ClientQueries.pipe(asMember(ownerMember));

      // The Acme client is created before the missing Globex choice fails the import.
      const exit = yield* integrationOperations
        .applyImport(
          ApplyImportCommand.make({
            provider: "float",
            credentials: Redacted.make({ apiKey: "float-token" }),
            externalProjectIds: [
              ExternalProjectId.make("101"),
              ExternalProjectId.make("102"),
            ],
            clients: {
              [ExternalClientId.make("1")]: ClientImport.cases.Create.make({}),
            },
          })
        )
        .pipe(Effect.exit);

      expect(Exit.isFailure(exit)).toBe(true);
      expect(yield* clientQueries.list).toStrictEqual([]);
      expect(yield* projectQueries.list).toStrictEqual([]);
    }).pipe(
      Effect.provide(
        Layer.mergeAll(
          pgliteRuntimeTestLayer,
          floatHttpClientLayer(floatProjectPages),
          testEncryptionLayer
        )
      )
    )
  );

  it.effect(
    "imports a project without a client when Float does not list its client",
    () =>
      Effect.gen(function* () {
        const { ownerMember } = yield* setup;

        const integrationOperations = yield* IntegrationOperations.pipe(
          asMember(ownerMember)
        );

        const projectQueries = yield* ProjectQueries.pipe(
          asMember(ownerMember)
        );

        expect(
          yield* integrationOperations.applyImport(
            ApplyImportCommand.make({
              provider: "float",
              credentials: Redacted.make({ apiKey: "float-token" }),
              externalProjectIds: [ExternalProjectId.make("106")],
              clients: {},
            })
          )
        ).toStrictEqual({ imported: 1 });

        expect(
          (yield* projectQueries.list).map(({ name, clientId }) => ({
            name,
            clientId,
          }))
        ).toStrictEqual([{ name: "Unlisted client work", clientId: null }]);
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            pgliteRuntimeTestLayer,
            floatHttpClientLayer([
              [
                {
                  project_id: 106,
                  name: "Unlisted client work",
                  client_id: 9,
                  active: 1,
                },
              ],
            ]),
            testEncryptionLayer
          )
        )
      )
  );

  it.effect("reports a rejected API key and fails on other errors", () =>
    Effect.gen(function* () {
      const { ownerMember } = yield* setup;

      const preview = (status: number) =>
        IntegrationQueries.pipe(
          asMember(ownerMember),
          Effect.flatMap((integrationQueries) =>
            integrationQueries.previewImport(
              "float",
              Redacted.make({ apiKey: "float-token" })
            )
          ),
          Effect.provide(floatStatusHttpClientLayer(status))
        );

      expect(yield* preview(401).pipe(Effect.flip)).toBeInstanceOf(
        ProviderCredentialsRejectedError
      );

      const notFound = yield* preview(404).pipe(Effect.exit);

      expect(Exit.isFailure(notFound) && Cause.hasDies(notFound.cause)).toBe(
        true
      );
    }).pipe(
      Effect.provide(
        Layer.mergeAll(pgliteRuntimeTestLayer, testEncryptionLayer)
      )
    )
  );

  it.effect("imports the chosen Float projects with their clients once", () =>
    Effect.gen(function* () {
      const { workspace, ownerMember } = yield* setup;

      const globex = yield* seedClient({ workspace, name: "Globex" });

      const integrationOperations = yield* IntegrationOperations.pipe(
        asMember(ownerMember)
      );

      const integrationQueries = yield* IntegrationQueries.pipe(
        asMember(ownerMember)
      );

      const projectQueries = yield* ProjectQueries.pipe(asMember(ownerMember));

      const clientQueries = yield* ClientQueries.pipe(asMember(ownerMember));

      const command = yield* ApplyImportCommand.makeEffect({
        provider: "float",
        credentials: Redacted.make({ apiKey: "float-token" }),
        externalProjectIds: [
          ExternalProjectId.make("101"),
          ExternalProjectId.make("102"),
        ],
        clients: {
          [ExternalClientId.make("1")]: ClientImport.cases.Create.make({}),
          [ExternalClientId.make("2")]: ClientImport.cases.Link.make({
            clientId: globex.id,
          }),
        },
      });

      expect(yield* integrationOperations.applyImport(command)).toStrictEqual({
        imported: 2,
      });

      const database = yield* Database;

      expect(
        (yield* database.drizzle.select().from(commandLogTable).execute())
          .map((row) => row.tag)
          .toSorted()
      ).toStrictEqual([
        "client/CreateClient",
        "project/CreateProject",
        "project/CreateProject",
      ]);

      const clients = yield* clientQueries.list;

      const acme = clients.find((client) => client.name === "Acme");

      expect(clients.map((client) => client.name).toSorted()).toStrictEqual([
        "Acme",
        "Globex",
      ]);

      expect(
        (yield* projectQueries.list)
          .map(({ name, clientId }) => ({ name, clientId }))
          .toSorted((a, b) => a.name.localeCompare(b.name))
      ).toStrictEqual([
        { name: "Acme website", clientId: acme?.id },
        { name: "Globex app", clientId: globex.id },
      ]);

      const preview = yield* integrationQueries.previewImport(
        command.provider,
        command.credentials
      );

      expect(
        preview.clients.map(({ externalId, clientId }) => ({
          externalId,
          clientId,
        }))
      ).toStrictEqual([
        { externalId: "1", clientId: acme?.id },
        { externalId: "2", clientId: globex.id },
      ]);

      expect(
        preview.projects.map(({ externalId, projectId }) => ({
          externalId,
          imported: projectId !== null,
        }))
      ).toStrictEqual([
        { externalId: "101", imported: true },
        { externalId: "102", imported: true },
        { externalId: "103", imported: false },
      ]);

      const laterIntegrationOperations = yield* IntegrationOperations.pipe(
        asMember(ownerMember),
        Effect.provide(
          floatHttpClientLayer([
            ...floatProjectPages,
            [{ project_id: 105, name: "Acme app", client_id: 1, active: 1 }],
          ])
        )
      );

      expect(
        yield* laterIntegrationOperations.applyImport({
          ...command,
          externalProjectIds: [
            ...preview.projects.map((project) => project.externalId),
            ExternalProjectId.make("105"),
          ],
          clients: {},
        })
      ).toStrictEqual({ imported: 2 });

      expect(yield* clientQueries.list).toHaveLength(2);

      expect(
        (yield* projectQueries.list).find(
          (project) => project.name === "Acme app"
        )?.clientId
      ).toBe(acme?.id);
    }).pipe(
      Effect.provide(
        Layer.mergeAll(
          pgliteRuntimeTestLayer,
          floatHttpClientLayer(floatProjectPages),
          testEncryptionLayer
        )
      )
    )
  );
  it.effect(
    "links several Float clients to one Client and maps them again when it is archived",
    () =>
      Effect.gen(function* () {
        const { workspace, ownerMember } = yield* setup;

        const acmeGroup = yield* seedClient({ workspace, name: "Acme Group" });

        const integrationOperations = yield* IntegrationOperations.pipe(
          asMember(ownerMember)
        );

        const commandDispatcher = yield* CommandDispatcher.pipe(
          asMember(ownerMember)
        );

        const projectQueries = yield* ProjectQueries.pipe(
          asMember(ownerMember)
        );

        const integrationQueries = yield* IntegrationQueries.pipe(
          asMember(ownerMember)
        );

        const command = yield* ApplyImportCommand.makeEffect({
          provider: "float",
          credentials: Redacted.make({ apiKey: "float-token" }),
          externalProjectIds: [
            ExternalProjectId.make("101"),
            ExternalProjectId.make("102"),
          ],
          clients: {
            [ExternalClientId.make("1")]: ClientImport.cases.Link.make({
              clientId: acmeGroup.id,
            }),
            [ExternalClientId.make("2")]: ClientImport.cases.Link.make({
              clientId: acmeGroup.id,
            }),
          },
        });

        expect(yield* integrationOperations.applyImport(command)).toStrictEqual(
          { imported: 2 }
        );

        expect(
          (yield* projectQueries.list).map((project) => project.clientId)
        ).toStrictEqual([acmeGroup.id, acmeGroup.id]);

        yield* commandDispatcher.dispatch(
          ArchiveClientCommand.make({
            input: {
              id: acmeGroup.id,
              archivedAt: yield* DateTime.now,
            },
          })
        );

        expect(
          (yield* integrationQueries.previewImport(
            command.provider,
            command.credentials
          )).clients.map((client) => client.clientId)
        ).toStrictEqual([null, null]);

        const laterIntegrationOperations = yield* IntegrationOperations.pipe(
          asMember(ownerMember),
          Effect.provide(
            floatHttpClientLayer([
              ...floatProjectPages,
              [{ project_id: 105, name: "Acme app", client_id: 1, active: 1 }],
            ])
          )
        );

        expect(
          yield* laterIntegrationOperations.applyImport({
            ...command,
            externalProjectIds: [ExternalProjectId.make("105")],
            clients: {
              [ExternalClientId.make("1")]: ClientImport.cases.Create.make({}),
            },
          })
        ).toStrictEqual({ imported: 1 });

        const acmeApp = (yield* projectQueries.list).find(
          (project) => project.name === "Acme app"
        );

        expect(acmeApp?.clientId).not.toBeNull();
        expect(acmeApp?.clientId).not.toBe(acmeGroup.id);
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            pgliteRuntimeTestLayer,
            floatHttpClientLayer(floatProjectPages),
            testEncryptionLayer
          )
        )
      )
  );
});
