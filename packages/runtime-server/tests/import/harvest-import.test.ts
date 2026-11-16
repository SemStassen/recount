import { describe, expect, it } from "@effect/vitest";
import {
  ExternalClientId,
  ExternalProjectId,
  ExternalScopeId,
} from "@recount/kernel";
import { Cause, Effect, Exit, Layer, Redacted } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ProviderCredentialsRejectedError } from "../../src/capabilities/connector/connector.ts";
import {
  ApplyImportCommand,
  ClientImport,
} from "../../src/capabilities/import/commands.ts";
import { ImportOperations } from "../../src/capabilities/import/import-operations.ts";
import { ImportQueries } from "../../src/capabilities/import/import-queries.ts";
import { ProjectQueries } from "../../src/capabilities/project/project-queries.ts";
import { Encryption } from "../../src/encryption/encryption.ts";
import {
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const harvestProjects = [
  {
    id: 201,
    name: "Acme website",
    notes: "Marketing site",
    is_active: true,
    client: { id: 1, name: "Acme" },
  },
  { id: 202, name: "Old Acme work", is_active: false, client: { id: 1 } },
  {
    id: 203,
    name: "Globex app",
    notes: null,
    is_active: true,
    client: { id: 2 },
  },
];

const harvestClients = [
  { id: 1, name: "Acme" },
  { id: 2, name: "Globex" },
];

const harvestHttpClientLayer = (
  accounts: ReadonlyArray<{ id: number; name: string; product: string }>
) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) => {
      if (url.host === "id.getharvest.com") {
        return Effect.succeed(
          HttpClientResponse.fromWeb(request, Response.json({ accounts }))
        );
      }

      if (request.headers["harvest-account-id"] !== "42") {
        return Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            new Response(null, { status: 403 })
          )
        );
      }

      // Serve one record per page, so the import must follow the cursor links.
      const records =
        url.pathname === "/v2/projects"
          ? harvestProjects.filter(
              (project) =>
                url.searchParams.get("is_active") !== "true" ||
                project.is_active
            )
          : harvestClients;

      const index = Number(url.searchParams.get("cursor") ?? "0");

      const next = new URL(url);
      next.searchParams.set("cursor", String(index + 1));

      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          Response.json({
            [url.pathname === "/v2/projects" ? "projects" : "clients"]:
              records.slice(index, index + 1),
            links: {
              next: index + 1 < records.length ? next.toString() : null,
            },
          })
        )
      );
    })
  );

const harvestStatusHttpClientLayer = (status: number) =>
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

const secrets = { accessToken: Redacted.make("harvest-token") };

const credentials = {
  provider: "harvest",
  secrets,
  externalScopeId: ExternalScopeId.make("42"),
} as const;

const setup = Effect.gen(function* () {
  const workspace = yield* seedWorkspace();

  return yield* seedUserWithWorkspaceMembership({ workspace, role: "owner" });
});

describe("Harvest project import", () => {
  it.effect("imports active Harvest projects from the Harvest account", () =>
    Effect.gen(function* () {
      const ownerWorkspaceMember = yield* setup;

      const importQueries = yield* ImportQueries.pipe(
        asWorkspaceMember(ownerWorkspaceMember)
      );

      const importOperations = yield* ImportOperations.pipe(
        asWorkspaceMember(ownerWorkspaceMember)
      );

      const projectQueries = yield* ProjectQueries.pipe(
        asWorkspaceMember(ownerWorkspaceMember)
      );

      const externalScopes = yield* importQueries.listExternalScopes({
        provider: "harvest",
        secrets,
      });

      expect(externalScopes).toStrictEqual([
        { externalScopeId: ExternalScopeId.make("42"), name: "Studio" },
      ]);

      const preview = yield* importQueries.preview(credentials);

      expect(preview.clients.map((client) => client.name)).toStrictEqual([
        "Acme",
        "Globex",
      ]);
      expect(
        preview.projects.map(({ externalId, externalClientId }) => ({
          externalId,
          externalClientId,
        }))
      ).toStrictEqual([
        { externalId: "201", externalClientId: "1" },
        { externalId: "203", externalClientId: "2" },
      ]);

      const result = yield* importOperations.apply(
        ApplyImportCommand.make({
          input: {
            credentials,
            externalProjectIds: [
              ExternalProjectId.make("201"),
              ExternalProjectId.make("203"),
            ],
            clients: {
              [ExternalClientId.make("1")]: ClientImport.cases.Create.make({}),
              [ExternalClientId.make("2")]: ClientImport.cases.Create.make({}),
            },
          },
        })
      );

      expect(result).toStrictEqual({ imported: 2 });

      expect(
        (yield* projectQueries.list)
          .map(({ name, summary, externalProject }) => ({
            name,
            summary,
            externalProject,
          }))
          .toSorted((a, b) => a.name.localeCompare(b.name))
      ).toStrictEqual([
        {
          name: "Acme website",
          summary: "Marketing site",
          externalProject: { provider: "harvest" },
        },
        {
          name: "Globex app",
          summary: "",
          externalProject: { provider: "harvest" },
        },
      ]);
    }).pipe(
      Effect.provide([
        pgliteRuntimeTestLayer,
        harvestHttpClientLayer([
          { id: 7, name: "Studio planning", product: "forecast" },
          { id: 42, name: "Studio", product: "harvest" },
        ]),
        testEncryptionLayer,
      ])
    )
  );

  it.effect(
    "reports a rejected token, an account the token doesn't reach, or a token without a Harvest account, and fails on other errors",
    () =>
      Effect.gen(function* () {
        const ownerWorkspaceMember = yield* setup;

        // The HTTP client is captured when the queries are built, so each case builds them.
        const importQueries = (
          httpClientLayer: Layer.Layer<HttpClient.HttpClient>
        ) =>
          ImportQueries.pipe(
            asWorkspaceMember(ownerWorkspaceMember),
            Effect.provide(httpClientLayer)
          );

        const preview = (
          externalScopeId: string,
          httpClientLayer: Layer.Layer<HttpClient.HttpClient>
        ) =>
          importQueries(httpClientLayer).pipe(
            Effect.flatMap((queries) =>
              queries.preview({
                ...credentials,
                externalScopeId: ExternalScopeId.make(externalScopeId),
              })
            )
          );

        const rejected = yield* preview(
          "42",
          harvestStatusHttpClientLayer(401)
        ).pipe(Effect.flip);

        expect(rejected).toBeInstanceOf(ProviderCredentialsRejectedError);

        const otherAccount = yield* preview(
          "7",
          harvestHttpClientLayer([])
        ).pipe(Effect.flip);

        expect(otherAccount).toBeInstanceOf(ProviderCredentialsRejectedError);

        const forecastOnly = yield* importQueries(
          harvestHttpClientLayer([
            { id: 7, name: "Studio planning", product: "forecast" },
          ])
        ).pipe(
          Effect.flatMap((queries) =>
            queries.listExternalScopes({ provider: "harvest", secrets })
          ),
          Effect.flip
        );

        expect(forecastOnly).toBeInstanceOf(ProviderCredentialsRejectedError);

        const notFound = yield* preview(
          "42",
          harvestStatusHttpClientLayer(404)
        ).pipe(Effect.exit);

        expect(Exit.isFailure(notFound) && Cause.hasDies(notFound.cause)).toBe(
          true
        );
      }).pipe(Effect.provide([pgliteRuntimeTestLayer, testEncryptionLayer]))
  );
});
