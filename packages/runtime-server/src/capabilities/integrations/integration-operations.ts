import {
  ClientLookupRepository,
  CreateClientCommand,
} from "@recount/domain/client";
import {
  ClientIntegration,
  ProjectIntegration,
} from "@recount/domain/integrations";
import { CreateProjectCommand, projectDefaults } from "@recount/domain/project";
import { Transaction } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { CommandDispatcher } from "#sync";

import { ClientIntegrationRepository } from "./client/client-integration-repository.ts";
import { ClientImport } from "./commands.ts";
import type {
  ApplyImportCommand,
  ImportSelection,
  CreateIntegrationCommand,
  DeleteIntegrationCommand,
  ImportIntegrationProjectsCommand,
} from "./commands.ts";
import { linkExternalRecords } from "./import-links.ts";
import { ImportLock } from "./import-lock.ts";
import { ImportReader } from "./import-reader.ts";
import type { ExternalRecords } from "./import-reader.ts";
import type { IntegrationNotFoundError } from "./integration-errors.ts";
import { IntegrationRepository } from "./integration-repository.ts";
import { Integration } from "./integration.ts";
import { ProjectIntegrationRepository } from "./project/project-integration-repository.ts";
import { IntegrationProviders } from "./providers/integration-providers.ts";
import type { ProviderCredentialsRejectedError } from "./providers/provider.ts";

interface IntegrationOperationsShape {
  createIntegration: (
    command: CreateIntegrationCommand
  ) => Effect.Effect<Integration, ProviderCredentialsRejectedError>;
  deleteIntegration: (
    command: DeleteIntegrationCommand
  ) => Effect.Effect<void, IntegrationNotFoundError>;
  importProjects: (
    command: ImportIntegrationProjectsCommand
  ) => Effect.Effect<
    { imported: number; skipped: number },
    IntegrationNotFoundError
  >;
  applyImport: (
    command: ApplyImportCommand
  ) => Effect.Effect<{ imported: number }>;
}

export class IntegrationOperations extends Context.Service<
  IntegrationOperations,
  IntegrationOperationsShape
>()("@recount/integrations/IntegrationOperations") {
  static readonly layer = Layer.effect(
    IntegrationOperations,
    Effect.gen(function* () {
      const transaction = yield* Transaction;
      const integrationRepository = yield* IntegrationRepository;
      const integrationProviders = yield* IntegrationProviders;
      const commandDispatcher = yield* CommandDispatcher;
      const projectIntegrationRepository = yield* ProjectIntegrationRepository;
      const clientIntegrationRepository = yield* ClientIntegrationRepository;
      const clientLookup = yield* ClientLookupRepository;
      const importReader = yield* ImportReader;
      const importLock = yield* ImportLock;

      const importExternalRecords = Effect.fnUntraced(function* (
        externalRecords: ExternalRecords,
        { externalProjectIds, clients }: ImportSelection
      ) {
        const { provider, externalScopeId } = externalRecords;

        return yield* commandDispatcher.runInCommandOrder(
          Effect.gen(function* () {
            yield* importLock.acquire({ provider, externalScopeId });

            const [clientIntegrations, projectIntegrations] = yield* Effect.all(
              [
                clientIntegrationRepository.listByScope({
                  provider,
                  externalScopeId,
                }),
                projectIntegrationRepository.listByScope({
                  provider,
                  externalScopeId,
                }),
              ],
              { concurrency: "unbounded" }
            );

            const clientLinks = yield* Effect.forEach(
              clientIntegrations,
              Effect.fnUntraced(function* (clientIntegration) {
                const client = yield* clientLookup.getById(
                  clientIntegration.clientId
                );

                return {
                  externalClientId: clientIntegration.externalClientId,
                  client,
                };
              }),
              { concurrency: 1 }
            );

            const linkedRecords = linkExternalRecords(externalRecords, {
              clients: clientLinks,
              projects: projectIntegrations,
            });

            const selectedProjectIds = new Set(externalProjectIds);

            const projectsToImport = linkedRecords.projects.filter(
              (externalProject) =>
                selectedProjectIds.has(externalProject.id) &&
                externalProject.projectId === null
            );

            const neededClientIds = new Set(
              projectsToImport.flatMap((externalProject) =>
                externalProject.externalClientId === null
                  ? []
                  : [externalProject.externalClientId]
              )
            );

            const clientIds = new Map(
              linkedRecords.clients.flatMap((externalClient) =>
                externalClient.clientId === null
                  ? []
                  : [[externalClient.id, externalClient.clientId] as const]
              )
            );

            const clientsToLink = linkedRecords.clients.filter(
              (externalClient) =>
                neededClientIds.has(externalClient.id) &&
                externalClient.clientId === null
            );

            yield* Effect.forEach(
              clientsToLink,
              Effect.fnUntraced(function* (externalClient) {
                // The import assistant asks for a choice for each needed client. A missing one means the Import Source changed after the preview.
                const clientImport = yield* Effect.fromNullishOr(
                  clients[externalClient.id]
                );

                const client = yield* ClientImport.match(clientImport, {
                  Create: Effect.fnUntraced(function* () {
                    const command = yield* CreateClientCommand.makeEffect({
                      input: {
                        name: externalClient.name,
                      },
                    });

                    yield* commandDispatcher.dispatch(command);

                    return { id: command.input.id };
                  }),
                  Link: ({ clientId }) => clientLookup.getById(clientId),
                });

                yield* clientIntegrationRepository.upsert(
                  ClientIntegration.make({
                    provider,
                    externalScopeId,
                    clientId: client.id,
                    externalClientId: externalClient.id,
                  })
                );

                clientIds.set(externalClient.id, client.id);
              }),
              { concurrency: 1, discard: true }
            );

            yield* Effect.forEach(
              projectsToImport,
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
                      externalProjectId: externalProject.id,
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

                yield* commandDispatcher.dispatch(command);

                yield* projectIntegrationRepository.insert(
                  ProjectIntegration.make({
                    provider,
                    externalScopeId,
                    projectId: command.input.id,
                    externalProjectId: externalProject.id,
                  })
                );
              }),
              { concurrency: 1, discard: true }
            );

            return projectsToImport.length;
          })
        );
      }, Effect.orDie);

      return IntegrationOperations.of({
        createIntegration: Effect.fn("IntegrationOperations.createIntegration")(
          function* ({ id, provider, credentials }) {
            yield* integrationProviders.get(provider)(credentials)
              .getExternalScopeId;

            return yield* transaction.run(
              Effect.gen(function* () {
                const integration =
                  yield* integrationRepository.insertIntegration(
                    Integration.make({
                      id,
                      provider,
                    })
                  );

                yield* integrationRepository.insertCredentials({
                  integrationId: integration.id,
                  credentials,
                });

                return integration;
              })
            );
          }
        ),
        deleteIntegration: Effect.fn("IntegrationOperations.deleteIntegration")(
          function* ({ id }) {
            return yield* transaction.run(
              Effect.gen(function* () {
                const integration = yield* integrationRepository.getById(id);

                yield* integrationRepository.delete(integration);
              })
            );
          }
        ),
        importProjects: Effect.fn("IntegrationOperations.importProjects")(
          function* ({ id }) {
            const integration = yield* integrationRepository.getById(id);

            const credentials = yield* integrationRepository.getCredentials(id);

            const externalRecords = yield* importReader
              .readExternalRecords(integration.provider, credentials)
              .pipe(Effect.orDie);

            const imported = yield* importExternalRecords(externalRecords, {
              externalProjectIds: externalRecords.projects.map(
                (project) => project.id
              ),
              clients: {},
            });

            return {
              imported,
              skipped: externalRecords.projects.length - imported,
            };
          }
        ),
        applyImport: Effect.fn("IntegrationOperations.applyImport")(
          function* (command) {
            const externalRecords = yield* importReader
              .readExternalRecords(command.provider, command.credentials)
              .pipe(Effect.orDie);

            const imported = yield* importExternalRecords(
              externalRecords,
              command
            );

            return { imported };
          }
        ),
      });
    })
  );
}
