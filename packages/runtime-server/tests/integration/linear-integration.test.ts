import { describe, expect, it } from "@effect/vitest";
import {
  commandLogTable,
  Database,
  integrationCredentialsTable,
} from "@recount/db";
import { Effect, Layer, Redacted, Schema } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ImportAllProjectsCommand } from "../../src/capabilities/import/commands.ts";
import { ImportOperations } from "../../src/capabilities/import/import-operations.ts";
import {
  CreateIntegrationCommand,
  DeleteIntegrationCommand,
} from "../../src/capabilities/integration/commands.ts";
import { IntegrationOperations } from "../../src/capabilities/integration/integration-operations.ts";
import { IntegrationQueries } from "../../src/capabilities/integration/integration-queries.ts";
import { ProjectQueries } from "../../src/capabilities/project/project-queries.ts";
import { EncryptedValue, Encryption } from "../../src/encryption/encryption.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const linearApiKey = "lin_api_studio";

const linearProjectPages = [
  [
    {
      id: "linear-project-1",
      name: "Website",
      color: "#3b82f6",
      description: "Marketing site",
    },
    {
      id: "linear-project-2",
      name: "Mobile app",
      color: "#22c55e",
      description: "",
    },
  ],
  [
    {
      id: "linear-project-3",
      name: "Internal",
      color: "#bec2c8",
      description: "",
    },
  ],
];

const GraphqlRequest = Schema.Struct({
  query: Schema.String,
  variables: Schema.Struct({
    after: Schema.optional(Schema.NullOr(Schema.String)),
  }),
});

/** Answers the GraphQL queries the Linear connector sends, and rejects every API key except `linearApiKey`. */
const linearHttpClientLayer = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request) =>
    Effect.gen(function* () {
      if (request.url !== "https://api.linear.app/graphql") {
        return HttpClientResponse.fromWeb(
          request,
          new Response(null, { status: 404 })
        );
      }

      if (request.headers.authorization !== linearApiKey) {
        return HttpClientResponse.fromWeb(
          request,
          Response.json(
            {
              errors: [
                {
                  message: "Authentication required, not authenticated",
                  extensions: { type: "authentication error" },
                },
              ],
            },
            { status: 400 }
          )
        );
      }

      const webRequest = yield* HttpClientRequest.toWeb(request).pipe(
        Effect.orDie
      );

      const body = yield* Effect.promise(async () => await webRequest.text());

      const { query, variables } = yield* Schema.decodeEffect(
        Schema.fromJsonString(GraphqlRequest)
      )(body).pipe(Effect.orDie);

      const page = Number(variables.after ?? 0);

      const data = query.includes("organization")
        ? { organization: { id: "linear-organization" } }
        : {
            projects: {
              nodes: linearProjectPages[page],
              pageInfo: {
                hasNextPage: page + 1 < linearProjectPages.length,
                endCursor: String(page + 1),
              },
            },
          };

      return HttpClientResponse.fromWeb(request, Response.json({ data }));
    })
  )
);

const testEncryptionLayer = Encryption.layer({
  key: Redacted.make("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="),
});

const setup = Effect.gen(function* () {
  const workspace = yield* seedWorkspace();

  return {
    ownerMember: yield* seedUserWithWorkspaceMembership({
      workspace,
      role: "owner",
    }),
  };
});

const createLinearIntegration = (apiKey: string) =>
  CreateIntegrationCommand.make({
    input: {
      credentials: {
        provider: "linear",
        secrets: { apiKey: Redacted.make(apiKey) },
      },
    },
  });

const listStoredCredentials = Effect.gen(function* () {
  const database = yield* Database;

  return yield* database.drizzle
    .select()
    .from(integrationCredentialsTable)
    .execute();
});

describe("Linear Integration", () => {
  it.effect(
    "stores the API key encrypted and lists the Integration without it",
    () =>
      Effect.gen(function* () {
        const { ownerMember } = yield* setup;

        const integrationOperations = yield* IntegrationOperations.pipe(
          asMember(ownerMember)
        );

        const integrationQueries = yield* IntegrationQueries.pipe(
          asMember(ownerMember)
        );

        const integration = yield* integrationOperations.create(
          createLinearIntegration(linearApiKey)
        );

        const integrations = yield* integrationQueries.list;

        expect(integrations).toStrictEqual([
          {
            id: integration.id,
            provider: "linear",
            createdByWorkspaceMemberId: ownerMember.activeWorkspaceMember.id,
          },
        ]);

        const [storedCredentials, ...otherCredentials] =
          yield* listStoredCredentials;

        expect(otherCredentials).toStrictEqual([]);
        expect(JSON.stringify(storedCredentials)).not.toContain(linearApiKey);

        const encryption = yield* Encryption;

        const encryptedCredentials = yield* Schema.decodeUnknownEffect(
          EncryptedValue
        )(storedCredentials?.credentials);

        const plaintext = yield* encryption.decrypt(encryptedCredentials);

        // The Integration row holds the provider, so only the secrets are encrypted.
        expect(plaintext).toBe(JSON.stringify({ apiKey: linearApiKey }));
      }).pipe(
        Effect.provide([
          pgliteRuntimeTestLayer,
          linearHttpClientLayer,
          testEncryptionLayer,
        ])
      )
  );

  it.effect("stores nothing when Linear rejects the API key", () =>
    Effect.gen(function* () {
      const { ownerMember } = yield* setup;

      const integrationOperations = yield* IntegrationOperations.pipe(
        asMember(ownerMember)
      );

      const integrationQueries = yield* IntegrationQueries.pipe(
        asMember(ownerMember)
      );

      const error = yield* integrationOperations
        .create(createLinearIntegration("lin_api_revoked"))
        .pipe(Effect.flip);

      const integrations = yield* integrationQueries.list;
      const storedCredentials = yield* listStoredCredentials;

      expect(error._tag).toBe("connector/ProviderCredentialsRejectedError");
      expect(integrations).toStrictEqual([]);
      expect(storedCredentials).toStrictEqual([]);
    }).pipe(
      Effect.provide([
        pgliteRuntimeTestLayer,
        linearHttpClientLayer,
        testEncryptionLayer,
      ])
    )
  );

  it.effect("deletes the Integration with its credentials", () =>
    Effect.gen(function* () {
      const { ownerMember } = yield* setup;

      const integrationOperations = yield* IntegrationOperations.pipe(
        asMember(ownerMember)
      );

      const integrationQueries = yield* IntegrationQueries.pipe(
        asMember(ownerMember)
      );

      const integration = yield* integrationOperations.create(
        createLinearIntegration(linearApiKey)
      );

      yield* integrationOperations.delete(
        DeleteIntegrationCommand.make({ input: { id: integration.id } })
      );

      const integrations = yield* integrationQueries.list;
      const storedCredentials = yield* listStoredCredentials;

      expect(integrations).toStrictEqual([]);
      expect(storedCredentials).toStrictEqual([]);
    }).pipe(
      Effect.provide([
        pgliteRuntimeTestLayer,
        linearHttpClientLayer,
        testEncryptionLayer,
      ])
    )
  );

  it.effect("imports every Linear project once through the Command Log", () =>
    Effect.gen(function* () {
      const { ownerMember } = yield* setup;

      const integrationOperations = yield* IntegrationOperations.pipe(
        asMember(ownerMember)
      );

      const importOperations = yield* ImportOperations.pipe(
        asMember(ownerMember)
      );

      const projectQueries = yield* ProjectQueries.pipe(asMember(ownerMember));

      const integration = yield* integrationOperations.create(
        createLinearIntegration(linearApiKey)
      );

      const importAllProjects = ImportAllProjectsCommand.make({
        input: { id: integration.id },
      });

      const firstImport =
        yield* importOperations.importAllProjects(importAllProjects);

      expect(firstImport).toStrictEqual({ imported: 3, skipped: 0 });

      const secondImport =
        yield* importOperations.importAllProjects(importAllProjects);

      expect(secondImport).toStrictEqual({ imported: 0, skipped: 3 });

      const projects = yield* projectQueries.list;

      expect(
        projects
          .map(({ name, color, summary, externalProject }) => ({
            name,
            color,
            summary,
            externalProject,
          }))
          .toSorted((a, b) => a.name.localeCompare(b.name))
      ).toStrictEqual([
        {
          name: "Internal",
          color: "#bec2c8",
          summary: "",
          externalProject: { provider: "linear" },
        },
        {
          name: "Mobile app",
          color: "#22c55e",
          summary: "",
          externalProject: { provider: "linear" },
        },
        {
          name: "Website",
          color: "#3b82f6",
          summary: "Marketing site",
          externalProject: { provider: "linear" },
        },
      ]);

      const database = yield* Database;

      const commandLog = yield* database.drizzle
        .select()
        .from(commandLogTable)
        .execute();

      expect(commandLog.map((row) => row.tag)).toStrictEqual([
        "project/CreateProject",
        "project/CreateProject",
        "project/CreateProject",
      ]);
    }).pipe(
      Effect.provide([
        pgliteRuntimeTestLayer,
        linearHttpClientLayer,
        testEncryptionLayer,
      ])
    )
  );

  it.effect("keeps the Integration out of reach of another Workspace", () =>
    Effect.gen(function* () {
      const { ownerMember } = yield* setup;

      const otherWorkspace = yield* seedWorkspace();

      const otherWorkspaceOwner = yield* seedUserWithWorkspaceMembership({
        workspace: otherWorkspace,
        role: "owner",
      });

      const integrationOperations = yield* IntegrationOperations.pipe(
        asMember(ownerMember)
      );

      const integration = yield* integrationOperations.create(
        createLinearIntegration(linearApiKey)
      );

      const otherWorkspaceIntegrationOperations =
        yield* IntegrationOperations.pipe(asMember(otherWorkspaceOwner));

      const otherWorkspaceIntegrationQueries = yield* IntegrationQueries.pipe(
        asMember(otherWorkspaceOwner)
      );

      const otherWorkspaceImportOperations = yield* ImportOperations.pipe(
        asMember(otherWorkspaceOwner)
      );

      const otherWorkspaceIntegrations =
        yield* otherWorkspaceIntegrationQueries.list;

      expect(otherWorkspaceIntegrations).toStrictEqual([]);

      const deleteError = yield* otherWorkspaceIntegrationOperations
        .delete(
          DeleteIntegrationCommand.make({ input: { id: integration.id } })
        )
        .pipe(Effect.flip);

      expect(deleteError._tag).toBe("integration/IntegrationNotFoundError");

      const importError = yield* otherWorkspaceImportOperations
        .importAllProjects(
          ImportAllProjectsCommand.make({ input: { id: integration.id } })
        )
        .pipe(Effect.flip);

      const storedCredentials = yield* listStoredCredentials;

      expect(importError._tag).toBe("integration/IntegrationNotFoundError");
      expect(storedCredentials).toHaveLength(1);
    }).pipe(
      Effect.provide([
        pgliteRuntimeTestLayer,
        linearHttpClientLayer,
        testEncryptionLayer,
      ])
    )
  );
});
