import {
  ClientNotFoundError,
  CreateClientCommand,
} from "@recount/domain/client";
import { ClientLookupRepository } from "@recount/domain/client/operations";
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
import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type {
  ClientId,
  CommandOperation,
  ExternalClientId,
} from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import {
  LinkClientCommand,
  LinkLookupRepository,
  LinkOperations,
  LinkProjectCommand,
} from "#capabilities/connector";
import { IntegrationLookupRepository } from "#capabilities/integration";
import { NestedCommandDispatcher } from "#sync";
import type { DispatchWithin, WorkspaceTransactionError } from "#sync";

import { linkExternalRecords } from "./import-links.ts";
import type { LinkedExternalProject } from "./import-links.ts";
import { ImportReader } from "./import-reader.ts";
import type { ExternalRecords } from "./import-reader.ts";

interface ImportOperationsShape {
  readonly applyIntegration: CommandOperation<
    typeof ApplyIntegrationImportCommand,
    { imported: number; skipped: number },
    WorkspaceTransactionError
  >;
  readonly apply: CommandOperation<
    typeof ApplyImportCommand,
    { imported: number },
    WorkspaceTransactionError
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
      const nestedCommandDispatcher = yield* NestedCommandDispatcher;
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

            const createProjectCommand = CreateProjectCommand.make({
              clientId,
              name: externalProject.name,
              color: externalProject.color ?? projectDefaults.color,
              summary: externalProject.summary ?? projectDefaults.summary,
            });

            yield* dispatch(createProjectCommand);

            yield* linkOperations
              .linkProject(
                LinkProjectCommand.make({
                  provider,
                  externalScopeId,
                  projectId: createProjectCommand.projectId,
                  externalProjectId: externalProject.externalId,
                })
              )
              .pipe(Effect.orDie);
          }),
          { concurrency: 1, discard: true }
        );
      });

      const resolveClientChoices = Effect.fnUntraced(function* (
        { provider, externalScopeId }: ExternalRecords,
        unlinkedClients: ReadonlyArray<{
          readonly externalId: ExternalClientId;
          readonly name: CreateClientCommand["name"];
        }>,
        choices: ImportSelection["clients"],
        clientIds: Map<ExternalClientId, ClientId>,
        dispatch: DispatchWithin<"manageClients">
      ) {
        const resolvedChoices = yield* Effect.forEach(
          unlinkedClients,
          Effect.fnUntraced(function* (externalClient) {
            const choice = choices[externalClient.externalId];

            if (choice === undefined) {
              return yield* new ImportClientChoiceMissingError({
                externalClientId: externalClient.externalId,
              });
            }

            return { externalClient, choice };
          }),
          { concurrency: 1 }
        );

        const linkedTargetIds = [
          ...new Set(
            resolvedChoices.flatMap(({ choice }) =>
              ClientImport.isAnyOf(["Link"])(choice) ? [choice.clientId] : []
            )
          ),
        ];

        const existingTargetClients =
          yield* clientLookupRepository.listByIds(linkedTargetIds);

        const existingTargetsById = new Map(
          existingTargetClients.map((client) => [client.id, client] as const)
        );

        for (const clientId of linkedTargetIds) {
          const targetClient = existingTargetsById.get(clientId);

          if (targetClient === undefined) {
            return yield* new ClientNotFoundError({ clientId });
          }

          if (!canAssignClient(targetClient)) {
            return yield* new ClientNotAssignableError({ clientId });
          }
        }

        yield* Effect.forEach(
          resolvedChoices,
          Effect.fnUntraced(function* ({ externalClient, choice }) {
            const resolvedClientId = yield* ClientImport.match(choice, {
              Create: Effect.fnUntraced(function* () {
                const createClientCommand = CreateClientCommand.make({
                  name: externalClient.name,
                });

                yield* dispatch(createClientCommand);

                return createClientCommand.clientId;
              }),
              Link: ({ clientId: targetClientId }) =>
                Effect.succeed(targetClientId),
            });

            yield* linkOperations
              .linkClient(
                LinkClientCommand.make({
                  provider,
                  externalScopeId,
                  clientId: resolvedClientId,
                  externalClientId: externalClient.externalId,
                })
              )
              .pipe(Effect.orDie);

            clientIds.set(externalClient.externalId, resolvedClientId);
          }),
          { concurrency: 1, discard: true }
        );

        return yield* Effect.void;
      });

      return ImportOperations.of({
        applyIntegration: makeCommandOperation(
          ApplyIntegrationImportCommand,
          workspaceActor,
          Effect.fn("ImportOperations.applyIntegration")(function* ({
            integrationId,
          }) {
            const credentials =
              yield* integrationLookupRepository.getCredentials(integrationId);

            const externalRecords =
              yield* importReader.readExternalRecords(credentials);

            const imported = yield* nestedCommandDispatcher.withTransaction(
              ApplyIntegrationImportCommand,
              Effect.fnUntraced(function* (dispatch) {
                yield* integrationLookupRepository.getExists(integrationId);

                const { plan, clientIds } = yield* planImportFromLinks(
                  externalRecords,
                  externalRecords.projects.map((project) => project.externalId)
                );

                yield* importProjects(
                  externalRecords,
                  plan.projects,
                  clientIds,
                  dispatch
                );

                return plan.projects.length;
              })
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
            credentials,
            externalProjectIds,
            clients,
          }) {
            const externalRecords =
              yield* importReader.readExternalRecords(credentials);

            const imported = yield* nestedCommandDispatcher.withTransaction(
              ApplyImportCommand,
              Effect.fnUntraced(function* (dispatch) {
                const { plan, clientIds } = yield* planImportFromLinks(
                  externalRecords,
                  externalProjectIds
                );

                yield* resolveClientChoices(
                  externalRecords,
                  plan.clients,
                  clients,
                  clientIds,
                  dispatch
                );

                yield* importProjects(
                  externalRecords,
                  plan.projects,
                  clientIds,
                  dispatch
                );

                return plan.projects.length;
              })
            );

            return { imported };
          })
        ),
      });
    })
  );
}
