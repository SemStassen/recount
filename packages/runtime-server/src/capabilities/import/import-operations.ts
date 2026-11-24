import { CreateClientCommand } from "@recount/domain/client";
import { ClientLookupRepository } from "@recount/domain/client/operations";
import {
  LinkClientCommand,
  LinkProjectCommand,
} from "@recount/domain/connector";
import {
  ApplyImportCommand,
  ApplyIntegrationImportCommand,
  ClientImport,
  ImportClientChoiceMissingError,
  planImport,
} from "@recount/domain/import";
import type { ImportSelection } from "@recount/domain/import";
import {
  canAssignClient,
  ClientNotAssignableError,
  CreateProjectCommand,
  projectDefaults,
} from "@recount/domain/project";
import {
  AuthorizationError,
  ClientId,
  deriveUuid,
  makeCommandOperation,
  ProjectId,
  WorkspaceActor,
} from "@recount/kernel";
import type {
  CommandOperation,
  ExternalClientId,
  ImportId,
} from "@recount/kernel";
import { Array, Context, Effect, Layer } from "effect";

import { LinkLookupRepository } from "#capabilities/connector";
import { IntegrationLookupRepository } from "#capabilities/integration";
import { CommandDispatcher } from "#sync";
import type { DispatchWithin } from "#sync";

import { linkExternalRecords } from "./import-links.ts";
import type { LinkedExternalProject } from "./import-links.ts";
import { ImportReader } from "./import-reader.ts";
import type { ExternalRecords } from "./import-reader.ts";

const importChunkSize = 100;

interface ImportOperationsShape {
  readonly applyIntegration: CommandOperation<
    typeof ApplyIntegrationImportCommand,
    { imported: number; skipped: number }
  >;
  readonly apply: CommandOperation<
    typeof ApplyImportCommand,
    { imported: number }
  >;
}

export class ImportOperations extends Context.Service<
  ImportOperations,
  ImportOperationsShape
>()("@recount/runtime-server/import/ImportOperations") {
  static readonly layer = Layer.effect(
    ImportOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const integrationLookupRepository = yield* IntegrationLookupRepository;
      const commandDispatcher = yield* CommandDispatcher;
      const linkLookupRepository = yield* LinkLookupRepository;
      const clientLookupRepository = yield* ClientLookupRepository;
      const importReader = yield* ImportReader;

      const planImportFromLinks = Effect.fnUntraced(function* (
        externalRecords: ExternalRecords,
        externalProjectIds: ImportSelection["externalProjectIds"]
      ) {
        const { provider, externalScopeId } = externalRecords;

        const [clientLinks, projectLinks] = yield* Effect.all(
          [
            linkLookupRepository.listClientLinks({ provider, externalScopeId }),
            linkLookupRepository.listProjectLinks({
              provider,
              externalScopeId,
            }),
          ],
          { concurrency: "unbounded" }
        );

        const uniqueClientIds = [
          ...new Set(clientLinks.map(({ clientId }) => clientId)),
        ];

        const clients =
          yield* clientLookupRepository.listByIds(uniqueClientIds);

        const clientsById = new Map(
          clients.map((client) => [client.id, client] as const)
        );

        const linkedClients = yield* Effect.forEach(
          clientLinks,
          Effect.fnUntraced(function* (clientLink) {
            const client = clientsById.get(clientLink.clientId);

            if (client === undefined) {
              return yield* Effect.die(
                new Error(
                  `Client Link references missing Client ${clientLink.clientId}.`
                )
              );
            }

            return { externalClientId: clientLink.externalClientId, client };
          }),
          { concurrency: 1 }
        );

        const linkedRecords = linkExternalRecords(externalRecords, {
          clients: linkedClients,
          projects: projectLinks,
        });

        return {
          plan: planImport(linkedRecords, externalProjectIds),
          clientIds: new Map(
            linkedRecords.clients.flatMap((externalClient) =>
              externalClient.clientId === null
                ? []
                : [
                    [
                      externalClient.externalId,
                      externalClient.clientId,
                    ] as const,
                  ]
            )
          ),
        };
      });

      const importProjectSlice = Effect.fnUntraced(function* (
        importId: ImportId,
        { provider, externalScopeId }: ExternalRecords,
        projects: ReadonlyArray<LinkedExternalProject>,
        clientIds: ReadonlyMap<ExternalClientId, ClientId>,
        dispatch: DispatchWithin<"manageProjects">
      ) {
        let importedCount = 0;

        yield* Effect.forEach(
          projects,
          Effect.fnUntraced(function* (externalProject) {
            const { externalClientId } = externalProject;

            const clientId =
              externalClientId === null
                ? null
                : (clientIds.get(externalClientId) ?? null);

            // The preview also shows this Project without a client, so the Import continues.
            if (externalClientId !== null && clientId === null) {
              yield* Effect.logWarning(
                "The Import Source did not list the client of an imported Project",
                {
                  provider,
                  externalProjectId: externalProject.externalId,
                  externalClientId,
                }
              );
            }

            const projectId = ProjectId.make(
              deriveUuid(
                importId,
                `project:entity:${externalProject.externalId}`
              )
            );

            const createCommand = CreateProjectCommand.make({
              projectId,
              clientId,
              name: externalProject.name,
              color: externalProject.color ?? projectDefaults.color,
              summary: externalProject.summary ?? projectDefaults.summary,
            });

            const createReceipt = yield* dispatch(
              createCommand,
              `project:create:${externalProject.externalId}`
            ).pipe(Effect.orDie);

            const linkCommand = LinkProjectCommand.make({
              provider,
              externalScopeId,
              projectId,
              externalProjectId: externalProject.externalId,
            });

            yield* dispatch(
              linkCommand,
              `project:link:${externalProject.externalId}`
            ).pipe(
              // Concurrent or replayed link conflicts mean the external project is already linked.
              Effect.catchTags({
                "connector/ExternalProjectAlreadyLinkedError": () =>
                  Effect.succeed("Duplicate" as const),
                "connector/ProjectAlreadyLinkedError": () =>
                  Effect.succeed("Duplicate" as const),
              }),
              Effect.orDie
            );

            if (createReceipt === "Applied") {
              importedCount += 1;
            }
          }),
          { concurrency: 1, discard: true }
        );

        return importedCount;
      });

      return ImportOperations.of({
        applyIntegration: makeCommandOperation(
          ApplyIntegrationImportCommand,
          workspaceActor,
          Effect.fn("ImportOperations.applyIntegration")(function* ({
            importId,
            integrationId,
          }) {
            const credentials =
              yield* integrationLookupRepository.getCredentials(integrationId);

            const externalRecords =
              yield* importReader.readExternalRecords(credentials);

            const planned = yield* commandDispatcher
              .withTransaction(
                ApplyIntegrationImportCommand,
                Effect.fnUntraced(function* (dispatch) {
                  yield* integrationLookupRepository.getProvider(integrationId);

                  const { plan, clientIds } = yield* planImportFromLinks(
                    externalRecords,
                    externalRecords.projects.map(
                      (project) => project.externalId
                    )
                  );

                  const firstChunk = plan.projects.slice(0, importChunkSize);

                  const remainingChunks = Array.chunksOf(
                    plan.projects.slice(importChunkSize),
                    importChunkSize
                  );

                  const importedFirst = yield* importProjectSlice(
                    importId,
                    externalRecords,
                    firstChunk,
                    clientIds,
                    dispatch
                  );

                  return {
                    importedFirst,
                    remainingChunks,
                    clientIds,
                  };
                }),
                { namespaceUuid: importId }
              )
              .pipe(
                Effect.catchTag("auth/WorkspaceAccessDeniedError", () =>
                  Effect.fail(new AuthorizationError())
                )
              );

            let imported = planned.importedFirst;

            yield* Effect.forEach(
              planned.remainingChunks,
              (chunk) =>
                commandDispatcher
                  .withTransaction(
                    ApplyIntegrationImportCommand,
                    Effect.fnUntraced(function* (dispatch) {
                      yield* integrationLookupRepository.getProvider(
                        integrationId
                      );

                      const count = yield* importProjectSlice(
                        importId,
                        externalRecords,
                        chunk,
                        planned.clientIds,
                        dispatch
                      );

                      imported += count;
                    }),
                    { namespaceUuid: importId }
                  )
                  .pipe(
                    Effect.catchTag("auth/WorkspaceAccessDeniedError", () =>
                      Effect.fail(new AuthorizationError())
                    )
                  ),
              { concurrency: 1, discard: true }
            );

            return {
              imported,
              skipped: externalRecords.projects.length - imported,
            };
          })
        ),
        apply: makeCommandOperation(
          ApplyImportCommand,
          workspaceActor,
          Effect.fn("ImportOperations.apply")(function* ({
            importId,
            credentials,
            externalProjectIds,
            clients,
          }) {
            const externalRecords =
              yield* importReader.readExternalRecords(credentials);

            const planned = yield* commandDispatcher
              .withTransaction(
                ApplyImportCommand,
                Effect.fnUntraced(function* (dispatch) {
                  const { provider, externalScopeId } = externalRecords;

                  const { plan, clientIds } = yield* planImportFromLinks(
                    externalRecords,
                    externalProjectIds
                  );

                  const resolvedChoices = yield* Effect.forEach(
                    plan.clients,
                    Effect.fnUntraced(function* (externalClient) {
                      const clientImport = yield* Effect.fromNullishOr(
                        clients[externalClient.externalId]
                      ).pipe(
                        Effect.mapError(
                          () =>
                            new ImportClientChoiceMissingError({
                              externalClientId: externalClient.externalId,
                            })
                        )
                      );

                      return yield* ClientImport.match(clientImport, {
                        Create: () =>
                          Effect.succeed({
                            kind: "create" as const,
                            externalClient,
                          }),
                        Link: Effect.fnUntraced(function* ({ clientId }) {
                          const linkedClient =
                            yield* clientLookupRepository.getById(clientId);

                          if (!canAssignClient(linkedClient)) {
                            return yield* new ClientNotAssignableError({
                              clientId,
                            });
                          }

                          return {
                            kind: "link" as const,
                            externalClient,
                            clientId: linkedClient.id,
                          };
                        }),
                      });
                    }),
                    { concurrency: 1 }
                  );

                  const firstClientBatch = resolvedChoices.slice(
                    0,
                    importChunkSize
                  );

                  const remainingClientChunks = Array.chunksOf(
                    resolvedChoices.slice(importChunkSize),
                    importChunkSize
                  );

                  yield* Effect.forEach(
                    firstClientBatch,
                    Effect.fnUntraced(function* (choice) {
                      const targetClientId =
                        choice.kind === "link"
                          ? choice.clientId
                          : ClientId.make(
                              deriveUuid(
                                importId,
                                `client:entity:${choice.externalClient.externalId}`
                              )
                            );

                      if (choice.kind === "create") {
                        yield* dispatch(
                          CreateClientCommand.make({
                            clientId: targetClientId,
                            name: choice.externalClient.name,
                          }),
                          `client:create:${choice.externalClient.externalId}`
                        );
                      }

                      yield* dispatch(
                        LinkClientCommand.make({
                          provider,
                          externalScopeId,
                          clientId: targetClientId,
                          externalClientId: choice.externalClient.externalId,
                        }),
                        `client:link:${choice.externalClient.externalId}`
                      );

                      clientIds.set(
                        choice.externalClient.externalId,
                        targetClientId
                      );
                    }, Effect.orDie),
                    { concurrency: 1, discard: true }
                  );

                  const projectBudgetInFirstTx = Math.max(
                    0,
                    importChunkSize - firstClientBatch.length
                  );

                  const firstProjectBatch =
                    remainingClientChunks.length === 0
                      ? plan.projects.slice(0, projectBudgetInFirstTx)
                      : [];

                  const remainingProjectChunks = Array.chunksOf(
                    plan.projects.slice(firstProjectBatch.length),
                    importChunkSize
                  );

                  const importedFirst =
                    firstProjectBatch.length === 0
                      ? 0
                      : yield* importProjectSlice(
                          importId,
                          externalRecords,
                          firstProjectBatch,
                          clientIds,
                          dispatch
                        );

                  return {
                    importedFirst,
                    remainingClientChunks,
                    remainingProjectChunks,
                    clientIds,
                  };
                }),
                { namespaceUuid: importId }
              )
              .pipe(
                Effect.catchTag("auth/WorkspaceAccessDeniedError", () =>
                  Effect.fail(new AuthorizationError())
                )
              );

            yield* Effect.forEach(
              planned.remainingClientChunks,
              (clientChunk) =>
                commandDispatcher
                  .withTransaction(
                    ApplyImportCommand,
                    Effect.fnUntraced(function* (dispatch) {
                      const { provider, externalScopeId } = externalRecords;

                      yield* Effect.forEach(
                        clientChunk,
                        Effect.fnUntraced(function* (choice) {
                          const targetClientId =
                            choice.kind === "link"
                              ? choice.clientId
                              : ClientId.make(
                                  deriveUuid(
                                    importId,
                                    `client:entity:${choice.externalClient.externalId}`
                                  )
                                );

                          if (choice.kind === "create") {
                            yield* dispatch(
                              CreateClientCommand.make({
                                clientId: targetClientId,
                                name: choice.externalClient.name,
                              }),
                              `client:create:${choice.externalClient.externalId}`
                            );
                          }

                          yield* dispatch(
                            LinkClientCommand.make({
                              provider,
                              externalScopeId,
                              clientId: targetClientId,
                              externalClientId:
                                choice.externalClient.externalId,
                            }),
                            `client:link:${choice.externalClient.externalId}`
                          );

                          planned.clientIds.set(
                            choice.externalClient.externalId,
                            targetClientId
                          );
                        }, Effect.orDie),
                        { concurrency: 1, discard: true }
                      );
                    }),
                    { namespaceUuid: importId }
                  )
                  .pipe(
                    Effect.catchTag("auth/WorkspaceAccessDeniedError", () =>
                      Effect.fail(new AuthorizationError())
                    )
                  ),
              { concurrency: 1, discard: true }
            );

            let imported = planned.importedFirst;

            yield* Effect.forEach(
              planned.remainingProjectChunks,
              (projectChunk) =>
                commandDispatcher
                  .withTransaction(
                    ApplyImportCommand,
                    Effect.fnUntraced(function* (dispatch) {
                      const count = yield* importProjectSlice(
                        importId,
                        externalRecords,
                        projectChunk,
                        planned.clientIds,
                        dispatch
                      );

                      imported += count;
                    }),
                    { namespaceUuid: importId }
                  )
                  .pipe(
                    Effect.catchTag("auth/WorkspaceAccessDeniedError", () =>
                      Effect.fail(new AuthorizationError())
                    )
                  ),
              { concurrency: 1, discard: true }
            );

            return { imported };
          })
        ),
      });
    })
  );
}
