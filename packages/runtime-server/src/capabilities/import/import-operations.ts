import {
  ClientLookupRepository,
  CreateClientCommand,
} from "@recount/domain/client";
import {
  ClientImport,
  ImportClientChoiceMissingError,
  planImport,
  ApplyImportCommand,
  ApplyIntegrationImportCommand,
} from "@recount/domain/import";
import type { ImportSelection } from "@recount/domain/import";
import {
  canAssignClient,
  ClientNotAssignableError,
  CreateProjectCommand,
  projectDefaults,
} from "@recount/domain/project";
import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type {
  ClientId,
  CommandOperation,
  ExternalClientId,
} from "@recount/kernel";
import { Context, Effect, Layer, SchemaIssue } from "effect";

import {
  LinkClientCommand,
  LinkLookupRepository,
  LinkOperations,
  LinkProjectCommand,
} from "#capabilities/connector";
import { IntegrationLookupRepository } from "#capabilities/integration";
import { CommandDispatcher } from "#sync";
import type { DispatchWithin } from "#sync";

import { linkExternalRecords } from "./import-links.ts";
import type { LinkedExternalProject } from "./import-links.ts";
import { ImportReader } from "./import-reader.ts";
import type { ExternalRecords } from "./import-reader.ts";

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
      const linkOperations = yield* LinkOperations;
      const clientLookupRepository = yield* ClientLookupRepository;
      const importReader = yield* ImportReader;

      // Runs inside `withTransaction`, after any other Import of the Workspace commits, so it plans against current links.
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

        const linkedClients = yield* Effect.forEach(
          clientLinks,
          Effect.fnUntraced(function* (clientLink) {
            // A Client Link references its Client by foreign key.
            const client = yield* clientLookupRepository
              .getById(clientLink.clientId)
              .pipe(Effect.orDie);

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

      const importProjects = Effect.fnUntraced(function* (
        { provider, externalScopeId }: ExternalRecords,
        projects: ReadonlyArray<LinkedExternalProject>,
        clientIds: ReadonlyMap<ExternalClientId, ClientId>,
        dispatch: DispatchWithin<"manageProjects">
      ) {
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

            const command = yield* CreateProjectCommand.makeEffect({
              input: {
                clientId,
                name: externalProject.name,
                color: externalProject.color ?? projectDefaults.color,
                summary: externalProject.summary ?? projectDefaults.summary,
              },
            });

            yield* dispatch(command);

            const linkCommand = yield* LinkProjectCommand.makeEffect({
              input: {
                provider,
                externalScopeId,
                projectId: command.input.id,
                externalProjectId: externalProject.externalId,
              },
            });

            yield* linkOperations.linkProject(linkCommand);
          }),
          { concurrency: 1, discard: true }
        );
      });

      return ImportOperations.of({
        applyIntegration: makeCommandOperation(
          ApplyIntegrationImportCommand,
          workspaceActor,
          Effect.fn("ImportOperations.applyIntegration")(function* ({
            input: { id },
          }) {
            const credentials =
              yield* integrationLookupRepository.getCredentials(id);

            const externalRecords =
              yield* importReader.readExternalRecords(credentials);

            const imported = yield* commandDispatcher
              .withTransaction(
                ApplyIntegrationImportCommand,
                Effect.fnUntraced(function* (dispatch) {
                  const { plan, clientIds } = yield* planImportFromLinks(
                    externalRecords,
                    externalRecords.projects.map(
                      (project) => project.externalId
                    )
                  );

                  yield* importProjects(
                    externalRecords,
                    plan.projects,
                    clientIds,
                    dispatch
                  );

                  return plan.projects.length;
                })
              )
              .pipe(Effect.orDie);

            return {
              imported,
              skipped: externalRecords.projects.length - imported,
            };
          })
        ),
        apply: makeCommandOperation(
          ApplyImportCommand,
          workspaceActor,
          Effect.fn("ImportOperations.apply")(function* ({ input }) {
            const externalRecords = yield* importReader.readExternalRecords(
              input.credentials
            );

            const imported = yield* commandDispatcher
              .withTransaction(
                ApplyImportCommand,
                Effect.fnUntraced(function* (dispatch) {
                  const { provider, externalScopeId } = externalRecords;

                  const { plan, clientIds } = yield* planImportFromLinks(
                    externalRecords,
                    input.externalProjectIds
                  );

                  yield* Effect.forEach(
                    plan.clients,
                    Effect.fnUntraced(function* (externalClient) {
                      // The Import Source gained a client since the preview, so the caller has not chosen for it.
                      const clientImport = yield* Effect.fromNullishOr(
                        input.clients[externalClient.externalId]
                      ).pipe(
                        Effect.mapError(
                          () =>
                            new ImportClientChoiceMissingError({
                              externalClientId: externalClient.externalId,
                            })
                        )
                      );

                      const client = yield* ClientImport.match(clientImport, {
                        Create: Effect.fnUntraced(function* () {
                          const command = yield* CreateClientCommand.makeEffect(
                            {
                              input: { name: externalClient.name },
                            }
                          );

                          yield* dispatch(command);

                          return { id: command.input.id };
                        }),
                        Link: Effect.fnUntraced(function* ({ clientId }) {
                          const linkedClient =
                            yield* clientLookupRepository.getById(clientId);

                          if (!canAssignClient(linkedClient)) {
                            return yield* new ClientNotAssignableError({
                              clientId,
                            });
                          }

                          return linkedClient;
                        }),
                      });

                      const linkCommand = yield* LinkClientCommand.makeEffect({
                        input: {
                          provider,
                          externalScopeId,
                          clientId: client.id,
                          externalClientId: externalClient.externalId,
                        },
                      });

                      yield* linkOperations.linkClient(linkCommand);

                      clientIds.set(externalClient.externalId, client.id);
                    }),
                    { concurrency: 1, discard: true }
                  );

                  yield* importProjects(
                    externalRecords,
                    plan.projects,
                    clientIds,
                    dispatch
                  );

                  return plan.projects.length;
                })
              )
              .pipe(
                // The Import's access covers every Command it dispatches.
                Effect.catchTag("authorization/AuthorizationError", Effect.die),
                Effect.catchIf(SchemaIssue.isIssue, Effect.die)
              );

            return { imported };
          })
        ),
      });
    })
  );
}
