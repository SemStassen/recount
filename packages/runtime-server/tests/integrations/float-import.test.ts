import { describe, expect, it } from "@effect/vitest";
import { ClientName, ClientOperations } from "@recount/domain/client";
import { Effect, Layer, Redacted } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { seedClient } from "../../seed/client.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ClientQueries } from "../../src/capabilities/client/client-queries.ts";
import { CreateIntegrationCommand } from "../../src/capabilities/integrations/commands.ts";
import { IntegrationOperations } from "../../src/capabilities/integrations/integration-operations.ts";
import { ProjectQueries } from "../../src/capabilities/project/project-queries.ts";
import { Encryption } from "../../src/encryption/encryption.ts";
import { asMember, RuntimeTestLayer } from "../harness/runtime.ts";

const floatClients = [
  { client_id: 1, name: "Acme" },
  { client_id: 2, name: "Globex" },
];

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
    manualAcme: yield* seedClient({ workspace, name: "Acme" }),
  };
});

describe("Float project import", () => {
  it.effect("imports active Float projects with their clients", () =>
    Effect.gen(function* () {
      const { ownerMember, manualAcme } = yield* setup;

      const integrationOperations = yield* IntegrationOperations.pipe(
        asMember(ownerMember)
      );

      const clientOperations = yield* ClientOperations.pipe(
        asMember(ownerMember)
      );

      const clientQueries = yield* ClientQueries.pipe(asMember(ownerMember));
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

      const importedClients = (yield* clientQueries.list).filter(
        (client) => client.id !== manualAcme.id
      );

      const clientIdByName = new Map(
        importedClients.map((client) => [client.name, client.id])
      );

      expect([...clientIdByName.keys()].toSorted()).toStrictEqual([
        "Acme",
        "Globex",
      ]);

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
          clientId: clientIdByName.get(ClientName.make("Acme")),
          color: "#3b82f6",
          summary: "Marketing site",
          externalProject: { provider: "float" },
        },
        {
          name: "Globex app",
          clientId: clientIdByName.get(ClientName.make("Globex")),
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

      const importedAcmeId = yield* Effect.fromNullishOr(
        clientIdByName.get(ClientName.make("Acme"))
      ).pipe(Effect.orDie);

      yield* clientOperations.update(importedAcmeId, {
        name: ClientName.make("Acme BV"),
      });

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

      expect(
        (yield* projectQueries.list).find(
          (project) => project.name === "Acme app"
        )?.clientId
      ).toBe(importedAcmeId);
      expect(yield* clientQueries.list).toHaveLength(3);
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
