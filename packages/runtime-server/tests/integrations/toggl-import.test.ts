import { describe, expect, it } from "@effect/vitest";
import {
  ExternalClientId,
  ExternalProjectId,
  ExternalScopeId,
} from "@recount/kernel";
import { Effect, Layer, Redacted } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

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

const togglHttpClientLayer = (bodies: {
  readonly clients: unknown;
  readonly projects: ReadonlyArray<unknown> | null;
}) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) => {
      const page = Number(url.searchParams.get("page"));
      const perPage = Number(url.searchParams.get("per_page"));

      // Unknown paths, like a workspace that the token's user is not in, answer 403.
      const body = {
        "/api/v9/me/workspaces": [{ id: 42, name: "Studio" }],
        "/api/v9/workspaces/42/clients": bodies.clients,
        "/api/v9/workspaces/42/projects":
          bodies.projects?.slice((page - 1) * perPage, page * perPage) ?? null,
      }[url.pathname];

      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          request.headers.authorization ===
            `Basic ${btoa("toggl-token:api_token")}` && body !== undefined
            ? Response.json(body)
            : new Response(null, { status: 403 })
        )
      );
    })
  );

const testEncryptionLayer = Encryption.layer({
  key: Redacted.make("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="),
});

const setup = Effect.gen(function* () {
  const workspace = yield* seedWorkspace();

  return yield* seedUserWithWorkspaceMembership({ workspace, role: "owner" });
});

describe("Toggl project import", () => {
  it.effect("imports the chosen Toggl projects with their clients", () =>
    Effect.gen(function* () {
      const ownerMember = yield* setup;

      const integrationOperations = yield* IntegrationOperations.pipe(
        asMember(ownerMember)
      );

      const projectQueries = yield* ProjectQueries.pipe(asMember(ownerMember));

      const clientQueries = yield* ClientQueries.pipe(asMember(ownerMember));

      const result = yield* integrationOperations.applyImport(
        ApplyImportCommand.make({
          credentials: {
            provider: "toggl",
            secrets: { apiKey: Redacted.make("toggl-token") },
            externalScopeId: ExternalScopeId.make("42"),
          },
          externalProjectIds: [
            ExternalProjectId.make("201"),
            ExternalProjectId.make("202"),
          ],
          clients: {
            [ExternalClientId.make("11")]: ClientImport.cases.Create.make({}),
          },
        })
      );

      expect(result).toStrictEqual({ imported: 2 });

      const acme = (yield* clientQueries.list).find(
        (client) => client.name === "Acme"
      );

      expect(
        (yield* projectQueries.list)
          .map(({ name, color, clientId, externalProject }) => ({
            name,
            color,
            clientId,
            externalProject,
          }))
          .toSorted((a, b) => a.name.localeCompare(b.name))
      ).toStrictEqual([
        {
          name: "Acme website",
          color: "#06aaf5",
          clientId: acme?.id,
          externalProject: { provider: "toggl" },
        },
        {
          name: "Internal",
          color: "#ffffff",
          clientId: null,
          externalProject: { provider: "toggl" },
        },
      ]);
    }).pipe(
      Effect.provide([
        pgliteRuntimeTestLayer,
        togglHttpClientLayer({
          clients: [{ id: 11, name: "Acme" }],
          projects: [
            {
              id: 201,
              name: "Acme website",
              client_id: 11,
              color: "#06aaf5",
            },
            { id: 202, name: "Internal", client_id: null, color: null },
          ],
        }),
        testEncryptionLayer,
      ])
    )
  );

  it.effect("previews an account without clients or projects", () =>
    Effect.gen(function* () {
      const ownerMember = yield* setup;

      const integrationQueries = yield* IntegrationQueries.pipe(
        asMember(ownerMember)
      );

      const preview = yield* integrationQueries.previewImport({
        provider: "toggl",
        secrets: { apiKey: Redacted.make("toggl-token") },
        externalScopeId: ExternalScopeId.make("42"),
      });

      expect(preview).toStrictEqual({ clients: [], projects: [] });
    }).pipe(
      Effect.provide([
        pgliteRuntimeTestLayer,
        togglHttpClientLayer({
          clients: null,
          projects: null,
        }),
        testEncryptionLayer,
      ])
    )
  );

  it.effect("reports a rejected API token", () =>
    Effect.gen(function* () {
      const ownerMember = yield* setup;

      const integrationQueries = yield* IntegrationQueries.pipe(
        asMember(ownerMember)
      );

      const failure = yield* integrationQueries
        .previewImport({
          provider: "toggl",
          secrets: { apiKey: Redacted.make("wrong-token") },
          externalScopeId: ExternalScopeId.make("42"),
        })
        .pipe(Effect.flip);

      expect(failure).toBeInstanceOf(ProviderCredentialsRejectedError);
    }).pipe(
      Effect.provide([
        pgliteRuntimeTestLayer,
        togglHttpClientLayer({
          clients: [],
          projects: [],
        }),
        testEncryptionLayer,
      ])
    )
  );

  it.effect("reads every page of projects", () =>
    Effect.gen(function* () {
      const ownerMember = yield* setup;

      const integrationQueries = yield* IntegrationQueries.pipe(
        asMember(ownerMember)
      );

      const preview = yield* integrationQueries.previewImport({
        provider: "toggl",
        secrets: { apiKey: Redacted.make("toggl-token") },
        externalScopeId: ExternalScopeId.make("42"),
      });

      expect(preview.projects).toHaveLength(201);
    }).pipe(
      Effect.provide([
        pgliteRuntimeTestLayer,
        togglHttpClientLayer({
          clients: [],
          projects: Array.from({ length: 201 }, (_, index) => ({
            id: index + 1,
            name: `Project ${index + 1}`,
          })),
        }),
        testEncryptionLayer,
      ])
    )
  );

  it.effect("lists the Toggl workspaces that the API token reaches", () =>
    Effect.gen(function* () {
      const ownerMember = yield* setup;

      const integrationQueries = yield* IntegrationQueries.pipe(
        asMember(ownerMember)
      );

      const externalScopes = yield* integrationQueries.listExternalScopes({
        provider: "toggl",
        secrets: { apiKey: Redacted.make("toggl-token") },
      });

      expect(externalScopes).toStrictEqual([
        { externalScopeId: ExternalScopeId.make("42"), name: "Studio" },
      ]);
    }).pipe(
      Effect.provide([
        pgliteRuntimeTestLayer,
        togglHttpClientLayer({ clients: [], projects: [] }),
        testEncryptionLayer,
      ])
    )
  );

  it.effect("rejects a Toggl workspace that the API token doesn't reach", () =>
    Effect.gen(function* () {
      const ownerMember = yield* setup;

      const integrationQueries = yield* IntegrationQueries.pipe(
        asMember(ownerMember)
      );

      const failure = yield* integrationQueries
        .previewImport({
          provider: "toggl",
          secrets: { apiKey: Redacted.make("toggl-token") },
          externalScopeId: ExternalScopeId.make("7"),
        })
        .pipe(Effect.flip);

      expect(failure).toBeInstanceOf(ProviderCredentialsRejectedError);
    }).pipe(
      Effect.provide([
        pgliteRuntimeTestLayer,
        togglHttpClientLayer({ clients: [], projects: [] }),
        testEncryptionLayer,
      ])
    )
  );
});
