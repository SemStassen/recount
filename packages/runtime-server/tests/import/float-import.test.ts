import { describe, expect, it } from "@effect/vitest";
import { commandLogTable, Database } from "@recount/db";
import { ArchiveClientCommand } from "@recount/domain/client";
import { ProviderCredentialsRejectedError } from "@recount/domain/connector";
import {
  ApplyImportCommand,
  ClientImport,
  ImportClientChoiceMissingError,
} from "@recount/domain/import";
import { ClientNotAssignableError } from "@recount/domain/project";
import { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import { Cause, DateTime, Effect, Exit, Layer, Redacted } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { Encryption } from "#encryption";

import { seedClient } from "../../seed/client.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ClientQueries } from "../../src/capabilities/client/client-queries.ts";
import { ImportOperations } from "../../src/capabilities/import/import-operations.ts";
import { ImportQueries } from "../../src/capabilities/import/import-queries.ts";
import { ProjectQueries } from "../../src/capabilities/project/project-queries.ts";
import {
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
  dispatchAs,
} from "../harness/runtime.ts";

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
    ownerWorkspaceMember: yield* seedUserWithWorkspaceMembership({
      workspace,
      role: "owner",
    }),
  };
});

describe("Float project import", () => {
  it.effect("imports active Float projects once", () =>
    Effect.gen(function* () {
      const { ownerWorkspaceMember } = yield* setup;

      const importOperations = yield* ImportOperations.pipe(
        asWorkspaceMember(ownerWorkspaceMember)
      );

      const projectQueries = yield* ProjectQueries.pipe(
        asWorkspaceMember(ownerWorkspaceMember)
      );

      const command = yield* ApplyImportCommand.makeEffect({
        input: {
          credentials: {
            provider: "float",
            secrets: { apiKey: Redacted.make("float-token") },
          },
          externalProjectIds: ["101", "102", "103"].map((id) =>
            ExternalProjectId.make(id)
          ),
          clients: {
            [ExternalClientId.make("1")]: ClientImport.cases.Create.make({}),
            [ExternalClientId.make("2")]: ClientImport.cases.Create.make({}),
          },
        },
      });

      const result = yield* importOperations.apply(command);
      expect(result).toStrictEqual({
        imported: 3,
      });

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
      Effect.provide([
        pgliteRuntimeTestLayer,
        floatHttpClientLayer(floatProjectPages),
        testEncryptionLayer,
      ])
    )
  );

  it.effect("writes nothing when a client choice is missing", () =>
    Effect.gen(function* () {
      const { ownerWorkspaceMember } = yield* setup;

      const importOperations = yield* ImportOperations.pipe(
        asWorkspaceMember(ownerWorkspaceMember)
      );

      const projectQueries = yield* ProjectQueries.pipe(
        asWorkspaceMember(ownerWorkspaceMember)
      );

      const clientQueries = yield* ClientQueries.pipe(
        asWorkspaceMember(ownerWorkspaceMember)
      );

      // The Acme client is created before the missing Globex choice fails the import.
      const error = yield* importOperations
        .apply(
          ApplyImportCommand.make({
            input: {
              credentials: {
                provider: "float",
                secrets: { apiKey: Redacted.make("float-token") },
              },
              externalProjectIds: [
                ExternalProjectId.make("101"),
                ExternalProjectId.make("102"),
              ],
              clients: {
                [ExternalClientId.make("1")]: ClientImport.cases.Create.make(
                  {}
                ),
              },
            },
          })
        )
        .pipe(Effect.flip);

      expect(error).toStrictEqual(
        new ImportClientChoiceMissingError({
          externalClientId: ExternalClientId.make("2"),
        })
      );
      const clients = yield* clientQueries.list;
      expect(clients).toStrictEqual([]);
      const projects = yield* projectQueries.list;
      expect(projects).toStrictEqual([]);
    }).pipe(
      Effect.provide([
        pgliteRuntimeTestLayer,
        floatHttpClientLayer(floatProjectPages),
        testEncryptionLayer,
      ])
    )
  );

  it.effect(
    "imports a project without a client when Float does not list its client",
    () =>
      Effect.gen(function* () {
        const { ownerWorkspaceMember } = yield* setup;

        const importOperations = yield* ImportOperations.pipe(
          asWorkspaceMember(ownerWorkspaceMember)
        );

        const projectQueries = yield* ProjectQueries.pipe(
          asWorkspaceMember(ownerWorkspaceMember)
        );

        const result = yield* importOperations.apply(
          ApplyImportCommand.make({
            input: {
              credentials: {
                provider: "float",
                secrets: { apiKey: Redacted.make("float-token") },
              },
              externalProjectIds: [ExternalProjectId.make("106")],
              clients: {},
            },
          })
        );

        expect(result).toStrictEqual({ imported: 1 });

        expect(
          (yield* projectQueries.list).map(({ name, clientId }) => ({
            name,
            clientId,
          }))
        ).toStrictEqual([{ name: "Unlisted client work", clientId: null }]);
      }).pipe(
        Effect.provide([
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
          testEncryptionLayer,
        ])
      )
  );

  it.effect("reports a rejected API key and fails on other errors", () =>
    Effect.gen(function* () {
      const { ownerWorkspaceMember } = yield* setup;

      const preview = (status: number) =>
        ImportQueries.pipe(
          asWorkspaceMember(ownerWorkspaceMember),
          Effect.flatMap((importQueries) =>
            importQueries.preview({
              provider: "float",
              secrets: { apiKey: Redacted.make("float-token") },
            })
          ),
          Effect.provide(floatStatusHttpClientLayer(status))
        );

      const previewFailure = yield* preview(401).pipe(Effect.flip);
      expect(previewFailure).toBeInstanceOf(ProviderCredentialsRejectedError);

      const applyFailure = yield* Effect.gen(function* () {
        const importOperations = yield* ImportOperations;

        const command = yield* ApplyImportCommand.makeEffect({
          input: {
            credentials: {
              provider: "float",
              secrets: { apiKey: Redacted.make("float-token") },
            },
            externalProjectIds: [],
            clients: {},
          },
        });

        return yield* importOperations.apply(command);
      }).pipe(
        asWorkspaceMember(ownerWorkspaceMember),
        Effect.provide(floatStatusHttpClientLayer(401)),
        Effect.flip
      );

      expect(applyFailure).toBeInstanceOf(ProviderCredentialsRejectedError);

      const notFound = yield* preview(404).pipe(Effect.exit);

      expect(Exit.isFailure(notFound) && Cause.hasDies(notFound.cause)).toBe(
        true
      );
    }).pipe(Effect.provide([pgliteRuntimeTestLayer, testEncryptionLayer]))
  );

  it.effect("imports the chosen Float projects with their clients once", () =>
    Effect.gen(function* () {
      const { workspace, ownerWorkspaceMember } = yield* setup;

      const globex = yield* seedClient({ workspace, name: "Globex" });

      const importOperations = yield* ImportOperations.pipe(
        asWorkspaceMember(ownerWorkspaceMember)
      );

      const importQueries = yield* ImportQueries.pipe(
        asWorkspaceMember(ownerWorkspaceMember)
      );

      const projectQueries = yield* ProjectQueries.pipe(
        asWorkspaceMember(ownerWorkspaceMember)
      );

      const clientQueries = yield* ClientQueries.pipe(
        asWorkspaceMember(ownerWorkspaceMember)
      );

      const command = yield* ApplyImportCommand.makeEffect({
        input: {
          credentials: {
            provider: "float",
            secrets: { apiKey: Redacted.make("float-token") },
          },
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
        },
      });

      const result = yield* importOperations.apply(command);
      expect(result).toStrictEqual({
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

      const preview = yield* importQueries.preview(command.input.credentials);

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

      const laterImportOperations = yield* ImportOperations.pipe(
        asWorkspaceMember(ownerWorkspaceMember),
        Effect.provide(
          floatHttpClientLayer([
            ...floatProjectPages,
            [{ project_id: 105, name: "Acme app", client_id: 1, active: 1 }],
          ])
        )
      );

      const laterResult = yield* laterImportOperations.apply(
        ApplyImportCommand.make({
          input: {
            ...command.input,
            externalProjectIds: [
              ...preview.projects.map((project) => project.externalId),
              ExternalProjectId.make("105"),
            ],
            clients: {},
          },
        })
      );

      expect(laterResult).toStrictEqual({ imported: 2 });

      const clientsAfter = yield* clientQueries.list;
      expect(clientsAfter).toHaveLength(2);

      expect(
        (yield* projectQueries.list).find(
          (project) => project.name === "Acme app"
        )?.clientId
      ).toBe(acme?.id);
    }).pipe(
      Effect.provide([
        pgliteRuntimeTestLayer,
        floatHttpClientLayer(floatProjectPages),
        testEncryptionLayer,
      ])
    )
  );
  it.effect("refuses to link a client to an archived Client", () =>
    Effect.gen(function* () {
      const { workspace, ownerWorkspaceMember } = yield* setup;

      const archivedClient = yield* seedClient({ workspace, name: "Acme" });

      yield* dispatchAs(ownerWorkspaceMember)(
        ArchiveClientCommand.make({
          input: { id: archivedClient.id, archivedAt: yield* DateTime.now },
        })
      );

      const importOperations = yield* ImportOperations.pipe(
        asWorkspaceMember(ownerWorkspaceMember)
      );

      const projectQueries = yield* ProjectQueries.pipe(
        asWorkspaceMember(ownerWorkspaceMember)
      );

      const error = yield* importOperations
        .apply(
          ApplyImportCommand.make({
            input: {
              credentials: {
                provider: "float",
                secrets: { apiKey: Redacted.make("float-token") },
              },
              externalProjectIds: [ExternalProjectId.make("101")],
              clients: {
                [ExternalClientId.make("1")]: ClientImport.cases.Link.make({
                  clientId: archivedClient.id,
                }),
              },
            },
          })
        )
        .pipe(Effect.flip);

      expect(error).toStrictEqual(
        new ClientNotAssignableError({ clientId: archivedClient.id })
      );
      expect(yield* projectQueries.list).toStrictEqual([]);
    }).pipe(
      Effect.provide([
        pgliteRuntimeTestLayer,
        floatHttpClientLayer(floatProjectPages),
        testEncryptionLayer,
      ])
    )
  );
  it.effect(
    "links several Float clients to one Client and maps them again when it is archived",
    () =>
      Effect.gen(function* () {
        const { workspace, ownerWorkspaceMember } = yield* setup;

        const acmeGroup = yield* seedClient({ workspace, name: "Acme Group" });

        const importOperations = yield* ImportOperations.pipe(
          asWorkspaceMember(ownerWorkspaceMember)
        );

        const dispatch = dispatchAs(ownerWorkspaceMember);

        const projectQueries = yield* ProjectQueries.pipe(
          asWorkspaceMember(ownerWorkspaceMember)
        );

        const importQueries = yield* ImportQueries.pipe(
          asWorkspaceMember(ownerWorkspaceMember)
        );

        const command = yield* ApplyImportCommand.makeEffect({
          input: {
            credentials: {
              provider: "float",
              secrets: { apiKey: Redacted.make("float-token") },
            },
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
          },
        });

        const result = yield* importOperations.apply(command);
        expect(result).toStrictEqual({ imported: 2 });

        expect(
          (yield* projectQueries.list).map((project) => project.clientId)
        ).toStrictEqual([acmeGroup.id, acmeGroup.id]);

        yield* dispatch(
          ArchiveClientCommand.make({
            input: {
              id: acmeGroup.id,
              archivedAt: yield* DateTime.now,
            },
          })
        );

        expect(
          (yield* importQueries.preview(command.input.credentials)).clients.map(
            (client) => client.clientId
          )
        ).toStrictEqual([null, null]);

        const laterImportOperations = yield* ImportOperations.pipe(
          asWorkspaceMember(ownerWorkspaceMember),
          Effect.provide(
            floatHttpClientLayer([
              ...floatProjectPages,
              [{ project_id: 105, name: "Acme app", client_id: 1, active: 1 }],
            ])
          )
        );

        const laterResult = yield* laterImportOperations.apply(
          ApplyImportCommand.make({
            input: {
              ...command.input,
              externalProjectIds: [ExternalProjectId.make("105")],
              clients: {
                [ExternalClientId.make("1")]: ClientImport.cases.Create.make(
                  {}
                ),
              },
            },
          })
        );

        expect(laterResult).toStrictEqual({ imported: 1 });

        const acmeApp = (yield* projectQueries.list).find(
          (project) => project.name === "Acme app"
        );

        expect(acmeApp?.clientId).not.toBeNull();
        expect(acmeApp?.clientId).not.toBe(acmeGroup.id);
      }).pipe(
        Effect.provide([
          pgliteRuntimeTestLayer,
          floatHttpClientLayer(floatProjectPages),
          testEncryptionLayer,
        ])
      )
  );
});
