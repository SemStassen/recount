import { describe, expect, it } from "@effect/vitest";
import { ClientOperations } from "@recount/domain/client";
import { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import { DateTime, Effect, Layer, Redacted } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { seedClient } from "../../seed/client.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ClientQueries } from "../../src/capabilities/client/client-queries.ts";
import {
  ApplyImportCommand,
  ClientImportChoice,
  CreateIntegrationCommand,
} from "../../src/capabilities/integrations/commands.ts";
import { IntegrationOperations } from "../../src/capabilities/integrations/integration-operations.ts";
import { IntegrationQueries } from "../../src/capabilities/integrations/integration-queries.ts";
import { ProjectQueries } from "../../src/capabilities/project/project-queries.ts";
import { Encryption } from "../../src/encryption/encryption.ts";
import { asMember, RuntimeTestLayer } from "../harness/runtime.ts";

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
          : [floatClients, 1];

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

const TestEncryptionLayer = Encryption.layer({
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
      const { ownerMember } = yield* setup;

      const integrationOperations = yield* IntegrationOperations.pipe(
        asMember(ownerMember)
      );

      const projectQueries = yield* ProjectQueries.pipe(asMember(ownerMember));

      const command = yield* CreateIntegrationCommand.makeEffect({
        provider: "float",
        credentials: Redacted.make({ apiKey: "float-token" }),
      });

      const integration = yield* integrationOperations.createIntegration(
        command.id,
        command.provider,
        command.credentials
      );

      expect(
        yield* integrationOperations.importProjects(integration.id)
      ).toStrictEqual({ imported: 3, skipped: 0 });

      const projectsByName = new Map(
        (yield* projectQueries.list).map((project) => [project.name, project])
      );

      expect(
        [...projectsByName.values()]
          .map(({ name, clientId, color, summary, externalProject }) => ({
            name,
            clientId,
            color,
            summary,
            externalProject,
          }))
          .toSorted((a, b) => a.name.localeCompare(b.name))
      ).toStrictEqual([
        {
          name: "Acme website",
          clientId: null,
          color: "#3b82f6",
          summary: "Marketing site",
          externalProject: { provider: "float" },
        },
        {
          name: "Globex app",
          clientId: null,
          color: "#ffffff",
          summary: "",
          externalProject: { provider: "float" },
        },
        {
          name: "Internal",
          clientId: null,
          color: "#ffffff",
          summary: "",
          externalProject: { provider: "float" },
        },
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
        yield* laterIntegrationOperations.importProjects(integration.id)
      ).toStrictEqual({ imported: 1, skipped: 3 });
    }).pipe(
      Effect.provide(
        Layer.mergeAll(
          RuntimeTestLayer,
          floatHttpClientLayer(floatProjectPages),
          TestEncryptionLayer
        )
      )
    )
  );

  it.effect("imports planned Float projects with their clients once", () =>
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
        plan: {
          externalProjectIds: [
            ExternalProjectId.make("101"),
            ExternalProjectId.make("102"),
          ],
          clients: [
            {
              externalClientId: ExternalClientId.make("1"),
              choice: ClientImportChoice.cases.Create.make({}),
            },
            {
              externalClientId: ExternalClientId.make("2"),
              choice: ClientImportChoice.cases.Link.make({
                clientId: globex.id,
              }),
            },
          ],
        },
      });

      expect(
        yield* integrationOperations.applyImport(
          command.provider,
          command.credentials,
          command.plan
        )
      ).toStrictEqual({ imported: 2 });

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
        yield* laterIntegrationOperations.applyImport(
          command.provider,
          command.credentials,
          {
            externalProjectIds: [
              ...preview.projects.map((project) => project.externalId),
              ExternalProjectId.make("105"),
            ],
            clients: [],
          }
        )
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
          RuntimeTestLayer,
          floatHttpClientLayer(floatProjectPages),
          TestEncryptionLayer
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

        const clientOperations = yield* ClientOperations.pipe(
          asMember(ownerMember)
        );

        const projectQueries = yield* ProjectQueries.pipe(
          asMember(ownerMember)
        );

        const command = yield* ApplyImportCommand.makeEffect({
          provider: "float",
          credentials: Redacted.make({ apiKey: "float-token" }),
          plan: {
            externalProjectIds: [
              ExternalProjectId.make("101"),
              ExternalProjectId.make("102"),
            ],
            clients: [
              {
                externalClientId: ExternalClientId.make("1"),
                choice: ClientImportChoice.cases.Link.make({
                  clientId: acmeGroup.id,
                }),
              },
              {
                externalClientId: ExternalClientId.make("2"),
                choice: ClientImportChoice.cases.Link.make({
                  clientId: acmeGroup.id,
                }),
              },
            ],
          },
        });

        expect(
          yield* integrationOperations.applyImport(
            command.provider,
            command.credentials,
            command.plan
          )
        ).toStrictEqual({ imported: 2 });

        expect(
          (yield* projectQueries.list).map((project) => project.clientId)
        ).toStrictEqual([acmeGroup.id, acmeGroup.id]);

        yield* clientOperations.archive(acmeGroup.id, yield* DateTime.now);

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
          yield* laterIntegrationOperations.applyImport(
            command.provider,
            command.credentials,
            {
              externalProjectIds: [ExternalProjectId.make("105")],
              clients: [
                {
                  externalClientId: ExternalClientId.make("1"),
                  choice: ClientImportChoice.cases.Create.make({}),
                },
              ],
            }
          )
        ).toStrictEqual({ imported: 1 });

        const acmeApp = (yield* projectQueries.list).find(
          (project) => project.name === "Acme app"
        );

        expect(acmeApp?.clientId).not.toBeNull();
        expect(acmeApp?.clientId).not.toBe(acmeGroup.id);
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            RuntimeTestLayer,
            floatHttpClientLayer(floatProjectPages),
            TestEncryptionLayer
          )
        )
      )
  );
});
