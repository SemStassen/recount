import {
  ClientLookupRepository,
  ClientOperations,
  CreateClientCommand,
} from "@recount/domain/client";
import {
  ClientIntegration,
  ProjectIntegration,
} from "@recount/domain/integrations";
import type { IntegrationProvider } from "@recount/domain/integrations";
import {
  CreateProjectCommand,
  ProjectOperations,
  projectDefaults,
} from "@recount/domain/project";
import { Transaction } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { ClientIntegrationRepository } from "./client/client-integration-repository.ts";
import { ClientImport } from "./commands.ts";
import type {
  ApplyImportCommand,
  CreateIntegrationCommand,
  DeleteIntegrationCommand,
  ImportIntegrationProjectsCommand,
} from "./commands.ts";
import { ImportReader } from "./import-reader.ts";
import type { ExternalRecords } from "./import-reader.ts";
import type {
  IntegrationCredentialsUnreadableError,
  IntegrationNotFoundError,
} from "./integration-errors.ts";
import { IntegrationRepository } from "./integration-repository.ts";
import { Integration } from "./integration.ts";
import { ProjectIntegrationRepository } from "./project/project-integration-repository.ts";
import { IntegrationProviders } from "./providers/integration-providers.ts";
import type { ProviderError } from "./providers/provider.ts";

interface IntegrationOperationsShape {
  createIntegration: (
    command: CreateIntegrationCommand
  ) => Effect.Effect<Integration, ProviderError>;
  deleteIntegration: (
    command: DeleteIntegrationCommand
  ) => Effect.Effect<void, IntegrationNotFoundError>;
  importProjects: (
    command: ImportIntegrationProjectsCommand
  ) => Effect.Effect<
    { imported: number; skipped: number },
    IntegrationNotFoundError | IntegrationCredentialsUnreadableError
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
      const projectOperations = yield* ProjectOperations;
      const projectIntegrationRepository = yield* ProjectIntegrationRepository;
      const clientIntegrationRepository = yield* ClientIntegrationRepository;
      const clientOperations = yield* ClientOperations;
      const clientLookup = yield* ClientLookupRepository;
      const importReader = yield* ImportReader;

      const importExternalRecords = Effect.fnUntraced(function* (
        provider: IntegrationProvider,
        externalRecords: ExternalRecords,
        {
          externalProjectIds,
          clients,
        }: Pick<ApplyImportCommand, "externalProjectIds" | "clients">
      ) {
        const { externalScopeId } = externalRecords;

        return yield* transaction.run(
          Effect.gen(function* () {
            const linkedRecords = yield* importReader.readLinks(
              provider,
              externalRecords
            );

            const plannedProjectIds = new Set(externalProjectIds);

            const projectsToImport = linkedRecords.projects.filter(
              (externalProject) =>
                plannedProjectIds.has(externalProject.id) &&
                externalProject.projectId === null
            );

            const neededClientIds = new Set(
              projectsToImport.flatMap((externalProject) =>
                externalProject.clientId === null
                  ? []
                  : [externalProject.clientId]
              )
            );

            const clientIds = new Map(
              linkedRecords.clients.flatMap((externalClient) =>
                externalClient.clientId === null
                  ? []
                  : [[externalClient.id, externalClient.clientId] as const]
              )
            );

            const clientImports = new Map(
              clients.map((clientImport) => [
                clientImport.externalClientId,
                clientImport,
              ])
            );

            const clientsToLink = linkedRecords.clients.filter(
              (externalClient) =>
                neededClientIds.has(externalClient.id) &&
                externalClient.clientId === null
            );

            yield* Effect.forEach(
              clientsToLink,
              Effect.fnUntraced(function* (externalClient) {
                const clientImport = clientImports.get(externalClient.id);

                // Without a ClientImport, the client's Projects import without a Client.
                if (clientImport === undefined) {
                  return;
                }

                const client = yield* ClientImport.match(clientImport, {
                  Create: () =>
                    CreateClientCommand.makeEffect({
                      name: externalClient.name,
                    }).pipe(Effect.flatMap(clientOperations.create)),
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
                const command = yield* CreateProjectCommand.makeEffect({
                  clientId:
                    externalProject.clientId === null
                      ? null
                      : (clientIds.get(externalProject.clientId) ?? null),
                  name: externalProject.name,
                  color: externalProject.color ?? projectDefaults.color,
                  summary: externalProject.summary ?? projectDefaults.summary,
                });

                const project = yield* projectOperations.create(command);

                yield* projectIntegrationRepository.insert(
                  ProjectIntegration.make({
                    provider,
                    externalScopeId,
                    projectId: project.id,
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
            const integration = yield* integrationRepository.getById(id);

            yield* integrationRepository.delete(integration);

            return yield* Effect.void;
          }
        ),
        importProjects: Effect.fn("IntegrationOperations.importProjects")(
          function* ({ id }) {
            const integration = yield* integrationRepository.getById(id);

            const credentials = yield* integrationRepository.getCredentials(id);

            const externalRecords = yield* importReader
              .readExternalRecords(integration.provider, credentials)
              .pipe(Effect.orDie);

            const imported = yield* importExternalRecords(
              integration.provider,
              externalRecords,
              {
                externalProjectIds: externalRecords.projects.map(
                  (project) => project.id
                ),
                clients: [],
              }
            );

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
              command.provider,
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
