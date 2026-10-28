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
import type { ExternalScopeId } from "@recount/kernel";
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
import type {
  IntegrationCredentialsUnreadableError,
  IntegrationNotFoundError,
} from "./integration-errors.ts";
import { IntegrationRepository } from "./integration-repository.ts";
import { Integration } from "./integration.ts";
import { ProjectIntegrationRepository } from "./project/project-integration-repository.ts";
import type { ApiKeyCredentials } from "./providers/api-key-credentials.ts";
import { IntegrationProviders } from "./providers/integration-providers.ts";
import type {
  ExternalClient,
  ExternalProject,
  ProviderError,
} from "./providers/provider.ts";

interface ExternalRecords {
  readonly externalScopeId: ExternalScopeId;
  readonly clients: ReadonlyArray<ExternalClient>;
  readonly projects: ReadonlyArray<ExternalProject>;
}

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

      const readExternalRecords = Effect.fnUntraced(function* (
        provider: IntegrationProvider,
        credentials: ApiKeyCredentials
      ) {
        const integrationProvider =
          integrationProviders.get(provider)(credentials);

        return yield* Effect.all(
          {
            externalScopeId: integrationProvider.getExternalScopeId,
            clients: integrationProvider.listClients,
            projects: integrationProvider.listProjects,
          },
          { concurrency: "unbounded" }
        );
      }, Effect.orDie);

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
            const clientIntegrations =
              yield* clientIntegrationRepository.listByScope({
                provider,
                externalScopeId,
              });

            const projectIntegrations =
              yield* projectIntegrationRepository.listByScope({
                provider,
                externalScopeId,
              });

            const linkedProjectIds = new Set(
              projectIntegrations.map(
                (projectIntegration) => projectIntegration.externalProjectId
              )
            );

            const plannedProjectIds = new Set(externalProjectIds);

            const projectsToImport = externalRecords.projects.filter(
              (externalProject) =>
                plannedProjectIds.has(externalProject.id) &&
                !linkedProjectIds.has(externalProject.id)
            );

            const neededClientIds = new Set(
              projectsToImport.flatMap((externalProject) =>
                externalProject.clientId === null
                  ? []
                  : [externalProject.clientId]
              )
            );

            const linkedClients = yield* Effect.forEach(
              clientIntegrations.filter((clientIntegration) =>
                neededClientIds.has(clientIntegration.externalClientId)
              ),
              Effect.fnUntraced(function* (clientIntegration) {
                const client = yield* clientLookup.getById(
                  clientIntegration.clientId
                );

                return [clientIntegration.externalClientId, client] as const;
              })
            );

            // An archived Client can't take new Projects, so the import links its external client again.
            const clientIds = new Map(
              linkedClients
                .filter(([, client]) => client.archivedAt === null)
                .map(([externalClientId, client]) => [
                  externalClientId,
                  client.id,
                ])
            );

            const clientImports = new Map(
              clients.map((clientImport) => [
                clientImport.externalClientId,
                clientImport,
              ])
            );

            const clientsToLink = externalRecords.clients.filter(
              (externalClient) =>
                neededClientIds.has(externalClient.id) &&
                !clientIds.has(externalClient.id)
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

            const externalRecords = yield* readExternalRecords(
              integration.provider,
              credentials
            );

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
            const externalRecords = yield* readExternalRecords(
              command.provider,
              command.credentials
            );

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
