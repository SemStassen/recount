import { describe, expect, it } from "@effect/vitest";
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

/** Float returns two pages of projects to cover paging. */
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

const FloatHttpClientLayer = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request, url) => {
    const page = Number(url.searchParams.get("page") ?? "1");

    const [body, pageCount] =
      url.pathname === "/v3/projects"
        ? [floatProjectPages[page - 1], floatProjectPages.length]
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
    existingAcme: yield* seedClient({ workspace, name: "Acme" }),
  };
});

describe("Float project import", () => {
  it.effect("imports active Float projects with their clients", () =>
    Effect.gen(function* () {
      const { ownerMember, existingAcme } = yield* setup;

      const integrationOperations = yield* IntegrationOperations.pipe(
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

      const clients = yield* clientQueries.list;
      const globex = clients.find((client) => client.name === "Globex");

      expect(clients.map((client) => client.name).toSorted()).toStrictEqual([
        "Acme",
        "Globex",
      ]);

      const projects = (yield* projectQueries.list)
        .map(({ name, clientId, color, summary, externalProject }) => ({
          name,
          clientId,
          color,
          summary,
          externalProject,
        }))
        .toSorted((a, b) => a.name.localeCompare(b.name));

      expect(projects).toStrictEqual([
        {
          name: "Acme website",
          clientId: existingAcme.id,
          color: "#3b82f6",
          summary: "Marketing site",
          externalProject: { provider: "float" },
        },
        {
          name: "Globex app",
          clientId: globex?.id,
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

      expect(
        yield* integrationOperations.importProjects(integration.id)
      ).toStrictEqual({ imported: 0, skipped: 3 });
    }).pipe(
      Effect.provide(
        Layer.mergeAll(
          RuntimeTestLayer,
          FloatHttpClientLayer,
          TestEncryptionLayer
        )
      )
    )
  );
});
